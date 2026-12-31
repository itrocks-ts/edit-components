import { Type }                     from '@itrocks/class-type'
import { compositeOf }              from '@itrocks/composition'
import { controlField }             from '@itrocks/form-controls'
import { escapeHtml }               from '@itrocks/form-controls'
import { formControl }              from '@itrocks/form-controls'
import { renderControl }            from '@itrocks/form-controls'
import { displayOf }                from '@itrocks/property-view'
import { displayOrderOf }           from '@itrocks/property-view'
import { fullWidthOf }              from '@itrocks/property-view'
import { labelOf }                  from '@itrocks/property-view'
import { labelTextOf }              from '@itrocks/property-view'
import { SubFields }                from '@itrocks/property-view'
import { SubFixedTable }            from '@itrocks/property-view'
import type { SubFormPresentation } from '@itrocks/property-view'
import type { SubTable }            from '@itrocks/property-view'
import { visibilityOf }             from '@itrocks/property-view'
import { readOnlyOf }               from '@itrocks/read-only'
import { ReflectClass }             from '@itrocks/reflect'
import { Reverse }                  from '@itrocks/sort'
import { sortOf }                   from '@itrocks/sort'
import { MayEntity }                from '@itrocks/storage'
import { HtmlResponse }             from '@itrocks/template'
import { Template }                 from '@itrocks/template'
import { EDIT, HTML, OUTPUT }       from '@itrocks/transformer'
import type { Direction }           from '@itrocks/transformer'
import { tr }                       from '@itrocks/translate'
import { AsyncLocalStorage }        from 'node:async_hooks'

export type ComponentCollectionField = {
	caption?:      string
	id:            string
	name:          string
	presentation?: SubFormPresentation
	property?:     string
}

type ComponentTableField = ComponentCollectionField & { presentation?: typeof SubFixedTable | typeof SubTable }

export type EditComponentsDependencies = {
	emptyCollectionField: (name: string) => { name: string, value: string }
}

const depends: EditComponentsDependencies = {
	emptyCollectionField: name => ({ name: name + '[]', value: '' })
}
const templateTypes = new AsyncLocalStorage<readonly Type[]>()

export function editComponentsDependsOn(dependencies: Partial<EditComponentsDependencies>)
{
	Object.assign(depends, dependencies)
}

async function sortValue(object: object, path: string[])
{
	let value: unknown = object
	for (const key of path) {
		if ((value === null) || (typeof value !== 'object')) return
		value = await (value as Record<string, unknown>)[key]
	}
	return (value instanceof Date) ? value.getTime() : value
}

async function sortedRows<T extends object>(values: readonly T[], type: Type<T>)
{
	const order = sortOf(type).map(path => ({
		direction: (path instanceof Reverse) ? -1 : 1,
		keys:      path.toString().split('.')
	}))
	if (!order.length) return values
	const rows = await Promise.all(values.map(async value => ({
		keys: await Promise.all(order.map(path => sortValue(value, path.keys))),
		value
	})))
	rows.sort((left, right) => {
		for (const [index, { direction }] of order.entries()) {
			const a = left.keys[index]
			const b = right.keys[index]
			if ((a === b) || ((a == null) && (b == null))) continue
			if (a == null) return direction
			if (b == null) return -direction
			const comparison = ((typeof a === 'number') || (typeof a === 'bigint')) && (typeof a === typeof b)
				? ((a < (b as typeof a)) ? -1 : 1)
				: String(a).localeCompare(String(b))
			if (comparison) return comparison * direction
		}
		return 0
	})
	return rows.map(row => row.value)
}

function componentColumns<T extends object>(type: Type<T>, action: Direction, fields: boolean)
{
	const properties = new ReflectClass(type).propertyNames
	return displayOrderOf(type)
		.filter(property => (property !== 'id') && properties.includes(property) && !compositeOf(type, property))
		.filter(property => visibilityOf(type, property, HTML, action) !== 'invisible')
		.map(name => ({
			caption:   escapeHtml(tr(fields ? labelTextOf(type, name) : displayOf(type, name))),
			fullWidth: fields && fullWidthOf(type, name),
			label:     fields && (labelOf(type, name) !== false),
			name
		}))
}

export function editComponents<T extends object>(
	values: readonly MayEntity<T>[], type: Type<T>, field: ComponentTableField
): Promise<string>

export function editComponents<T extends object>(
	values: readonly MayEntity<T>[], type: Type<T>, field: ComponentCollectionField
): Promise<string | HtmlResponse>

export async function editComponents<T extends object>(
	values: readonly MayEntity<T>[], type: Type<T>, field: ComponentCollectionField
): Promise<string | HtmlResponse>
{
	const ancestors = templateTypes.getStore() ?? []
	// Stop expanding the blank-row template when a component type repeats.
	if (ancestors.includes(type)) return ''

	const fields      = field.presentation === SubFields
	const fixed       = field.presentation === SubFixedTable
	const appendRow   = !fixed && escapeHtml(tr(fields ? 'Add' : 'Add row'))
	const columns     = componentColumns(type, EDIT, fields)
	const emptyField  = depends.emptyCollectionField(field.name)
	const insertAfter = !fixed && escapeHtml(tr('Insert row after'))
	const selectRow   = !fixed && escapeHtml(tr('Select row'))
	const rowToken    = '__itrocks_row_' + field.name.split('.').length + '__'
	const rows        = await sortedRows(values, type)

	const row = async (value: MayEntity<T>, index: number | string) => {
		const prefix = field.name + '.' + index
		const cells  = await Promise.all(columns.map(async ({ fullWidth, label, name }) => {
			const visibility = await visibilityOf<T>(value, name, HTML, EDIT, () => value[name])
			if (visibility === 'invisible') {
				return { content: '', editable: false }
			}
			const editable = !readOnlyOf(value, name)
			if (fixed && !editable) {
				const scope = { container: false, label: false, prefix }
				return {
					content:    await formControl(await value[name], value, name, scope),
					editable,
					readOnlyId: controlField(value, name, scope).id
				}
			}
			return {
				collection: field.name,
				content:    fields
					? await formControl(await value[name], value, name, { prefix })
					: await renderControl<T>(value, name, prefix),
				edit:       true,
				editable,
				fullWidth,
				index,
				label,
				output:     false,
				property:   (field.property ?? field.name) + '.' + String(name)
			}
		}))
		return {
			appendRow,
			cells:      fields ? cells.filter(cell => cell.content) : cells,
			collection: field.name,
			index,
			identifier: (('id' in value) && value.id)
				? escapeHtml(value.id)
				: '',
			insertAfter,
			prefix,
			remove:     fields && escapeHtml(tr('Delete')),
			selectRow:  selectRow && (selectRow + ' ' + index)
		}
	}

	const template = new Template({
		appendRow,
		caption:     field.caption && escapeHtml(field.caption),
		collection:  field.name,
		columns,
		emptyField:  { name: escapeHtml(emptyField.name), value: escapeHtml(emptyField.value) },
		fixed,
		id:          field.id,
		insertFirst: !fixed && escapeHtml(tr('Insert first row')),
		readOnly:    false,
		removeRow:   escapeHtml(tr('Delete 1 row')),
		removeRows:  escapeHtml(tr('Delete $1 rows', ['%count%'])),
		removeSpan:  columns.length + 1,
		rowActions:  escapeHtml(tr('Row actions')),
		rowToken:    !fixed && rowToken,
		rows:        await Promise.all(rows.map((value, index) => row(value, index + 1))),
		selectRow,
		selectRows:  escapeHtml(tr('Select rows')),
		template:    !fixed && await templateTypes.run([...ancestors, type], () => row(new type, rowToken))
	})
	return fields
		? renderFields(template)
		: template.parseFile(__dirname + '/edit-components.html')
}

export function outputComponents<T extends object>(
	values:         readonly MayEntity<T>[],
	type:           Type<T>,
	propertyOutput: (object: T, property: keyof T) => Promise<string>,
	field?:         ComponentTableField
): Promise<string>
export function outputComponents<T extends object>(
	values:         readonly MayEntity<T>[],
	type:           Type<T>,
	propertyOutput: (object: T, property: keyof T) => Promise<string>,
	field?:         ComponentCollectionField
): Promise<string | HtmlResponse>
export async function outputComponents<T extends object>(
	values:         readonly MayEntity<T>[],
	type:           Type<T>,
	propertyOutput: (object: T, property: keyof T) => Promise<string>,
	field?:         ComponentCollectionField
): Promise<string | HtmlResponse>
{
	const fields  = field?.presentation === SubFields
	const columns = componentColumns(type, OUTPUT, fields)
	const rows    = await sortedRows(values, type)

	const template = new Template({
		columns,
		fixed:    false,
		readOnly: true,
		rowToken: false,
		rows:     await Promise.all(rows.map(async (value, index) => {
			const cells = await Promise.all(columns.map(async ({ caption, fullWidth, label, name }) => {
				const visibility = await visibilityOf<T>(value, name, HTML, OUTPUT, () => value[name])
				if (visibility === 'invisible') {
					return { content: '', editable: false }
				}
				return {
					caption,
					collection: '',
					content:    await propertyOutput(value, name),
					edit:       false,
					editable:   false,
					fullWidth,
					index:      index + 1,
					label,
					output:     true,
					property:   field && ((field.property ?? field.name) + '.' + String(name))
				}
			}))
			return {
				cells:     fields ? cells.filter(cell => cell.property) : cells,
				remove:    false,
				selectRow: ''
			}
		})),
		selectRow: ''
	})
	return fields
		? renderFields(template)
		: template.parseFile(__dirname + '/table.html')
}

async function renderFields(template: Template)
{
	// Let the enclosing page load assets required by the controls, including those in the blank row.
	template.included = true
	const html        = await template.parseFile(__dirname + '/fields.html')
	return new HtmlResponse(html, ...template.addLinks)
}
