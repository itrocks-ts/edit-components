import { loadCss }           from '@itrocks/asset-loader/asset-loader.js'
import { build }             from '@itrocks/build/build.js'
import { TableEdit }         from '@itrocks/table/edit.js'
import { tableByElement }    from '@itrocks/table/table.js'
import { AdditionalColumns } from './additional-columns.js'
import { AppendRow }         from './append-row.js'
import { AutomaticLastRow }  from './automatic-last-row.js'
import { ComponentControls } from './component-controls.js'
import { DeleteRows }        from './delete-rows.js'
import { DynamicRows }       from './dynamic-rows.js'
import { controlSelector }   from './fields.js'
import { InsertRow }         from './insert-row.js'
import { RowNames }          from './row-names.js'
import { RowSelection }      from './row-selection.js'
import { subFields }         from './sub-fields.js'

const editors = new WeakSet<HTMLElement>()

build('table.component-table, li.component-add', () => loadCss('/@itrocks/edit-components/edit-components.css'))

build<HTMLElement>('li.component-add[data-row-token]', add => {
	if (editors.has(add)) return
	editors.add(add)
	subFields(add)
})

build<HTMLTableElement>('table.component-table[data-fixed-rows]', table => {
	if (editors.has(table)) return
	editors.add(table)
	tableByElement(table, { plugins: [ComponentControls, TableEdit] })
})

build<HTMLTableElement>('table.component-table[data-row-token]', table =>
{
	if (editors.has(table)) return
	editors.add(table)

	const template = table.nextElementSibling as HTMLTemplateElement
	const names    = new RowNames(table.dataset.rowToken!)

	const dynamicRows = new DynamicRows({
		prepare:  (fragment, index) => names.prepare(fragment, index),
		renumber: (rows, inserting) => names.renumber(rows, inserting),
		template
	})
	const appendRow = new AppendRow({
		append: () => {
			const row = dynamicRows.insert(null)
			row.querySelector<HTMLElement>(`:scope > [data-component-control] :is(${controlSelector})`)?.focus()
		}
	})

	tableByElement(table, {
		plugins: [
			AdditionalColumns,
			appendRow,
			AutomaticLastRow,
			ComponentControls,
			DeleteRows,
			dynamicRows,
			InsertRow,
			RowSelection,
			TableEdit
		]
	})
})
