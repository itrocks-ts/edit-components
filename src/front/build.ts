import { loadCss }        from '@itrocks/asset-loader/asset-loader.js'
import { build }          from '@itrocks/build/build.js'
import { TableEdit }      from '@itrocks/table/edit.js'
import { tableByElement } from '@itrocks/table/table.js'

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

const controlSelector    = 'input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])'
const initialValues      = new WeakMap<Field, string>()
const partialSelections  = new WeakMap<HTMLTableElement, Set<HTMLInputElement>>()
const rowCheckbox        = '.row-selection > input[type=checkbox]'
const rowCheckboxes      = `:scope > tr > ${rowCheckbox}`
const rowIdentifier      = ':scope > .row-selection > input[type=hidden]'
const selection          = rowCheckboxes + ':checked'
const tableSelector      = 'table.component-table[data-row-token]'
const valueFieldSelector = `:is(${controlSelector}):not([data-form-action])`

function fieldValue(field: Field)
{
	if (
		(field instanceof HTMLInputElement)
		&& ((field.type === 'checkbox') || (field.type === 'radio'))
		&& !field.checked
	) {
		return ''
	}
	if (field instanceof HTMLSelectElement && field.multiple) {
		return [...field.selectedOptions].map(option => option.value).join('\n')
	}
	return field.value.trim()
}

function isEmptyNewRow(row: HTMLTableRowElement)
{
	return !row.querySelector<HTMLInputElement>(rowIdentifier)!.value && !rowHasValues(row)
}

function revealColumns(first: HTMLElement, last: HTMLElement)
{
	for (let scroll = last.parentElement; scroll; scroll = scroll.parentElement) {
		if (scroll.scrollWidth <= scroll.clientWidth || !/^(auto|overlay|scroll)$/.test(getComputedStyle(scroll).overflowX)) {
			continue
		}
		const left        = scroll.getBoundingClientRect().left + scroll.clientLeft
		const right       = left + scroll.clientWidth
		const firstBounds = first.getBoundingClientRect()
		const lastBounds  = last.getBoundingClientRect()
		const start       = Math.min(firstBounds.left, lastBounds.left)
		const end         = Math.max(firstBounds.right, lastBounds.right)
		const offset      = (end > right) ? (end - right) : Math.min(0, start - left)
		if (!offset) continue
		scroll.scrollBy({ behavior: 'instant', left: offset })
	}
}

function rowFields(row: HTMLTableRowElement)
{
	return row.querySelectorAll<Field>(`:scope > [data-component-control] ${valueFieldSelector}`)
}

function rowHasValues(row: HTMLTableRowElement)
{
	return [...rowFields(row)].some(field => {
		if (field.validity.badInput) return true
		const value = fieldValue(field)
		return !!value && (value !== initialValues.get(field))
	})
}

function setRowIndex(fragment: DocumentFragment, token: string, index: string)
{
	for (const element of fragment.querySelectorAll('*')) {
		for (const attribute of element.attributes) {
			if (attribute.value.includes(token)) attribute.value = attribute.value.replaceAll(token, index)
		}
		if (element instanceof HTMLTemplateElement) setRowIndex(element.content, token, index)
	}
}

function renameFields(root: DocumentFragment | HTMLElement, from: string, to: string)
{
	for (const element of root.querySelectorAll('[name], [data-field-name], template')) {
		for (const attribute of ['name', 'data-field-name']) {
			const value = element.getAttribute(attribute)
			if (value?.startsWith(from)) element.setAttribute(attribute, to + value.slice(from.length))
		}
		if (element instanceof HTMLTemplateElement) renameFields(element.content, from, to)
	}
}

function numberRows(body: HTMLTableSectionElement, inserting: boolean)
{
	const rows = Array.from(body.rows, (row, index) => ({ row, number: String(index + 1) }))
	// Move field names into freed positions, keeping radio groups separate.
	if (inserting) rows.reverse()
	for (const { row, number } of rows) {
		const id     = row.querySelector<HTMLInputElement>(rowIdentifier)!
		const check  = row.querySelector<HTMLInputElement>(`:scope > ${rowCheckbox}`)!
		const from   = id.name.slice(0, -2)
		const to     = from.replace(/\d+\.$/, number + '.')
		// Keep DOM IDs stable for controls that are already active.
		if (from !== to) {
			renameFields(row, from, to)
		}
		check.setAttribute('aria-label', check.getAttribute('aria-label')!.replace(/\d+$/, number))
	}
}

document.addEventListener('formdata', event => {
	const form = event.target
	if (!(form instanceof HTMLFormElement)) return
	for (const table of form.querySelectorAll<HTMLTableElement>(tableSelector)) {
		const rows = table.tBodies[0].rows
		// Enter can submit the form while the automatically appended row is still visible.
		for (let position = rows.length - 1; position >= 0 && isEmptyNewRow(rows[position]); position --) {
			for (const field of rows[position].querySelectorAll('[name]')) {
				event.formData.delete(field.getAttribute('name')!)
			}
		}
	}
}, true)

build('table.component-table', () => loadCss('/@itrocks/edit-components/edit-components.css'))

window.addEventListener('pagehide', () => {

	for (const table of document.querySelectorAll<HTMLTableElement>(tableSelector)) {
		partialSelections.get(table)?.clear()
	}
})

build<HTMLTableElement>(tableSelector, table => {
	if (partialSelections.has(table)) return

	const body         = table.tBodies[0]
	const actions      = table.tFoot!
	const add          = table.tHead!.querySelector<HTMLButtonElement>('[data-insert-row="first"]')!
	const append       = table.tHead!.querySelector<HTMLButtonElement>('[data-insert-row="last"]')!
	const columns      = table.tHead!.querySelector<HTMLButtonElement>('.component-column-toggle > [aria-expanded]')!
	const headToggle   = table.tHead!.querySelector<HTMLInputElement>('[data-toggle-rows]')!
	const insertion    = add.parentElement!
	const partial      = new Set<HTMLInputElement>()
	const remove       = actions.querySelector<HTMLButtonElement>('[data-remove-rows]')!
	const removeOne    = remove.textContent!
	const template     = table.nextElementSibling as HTMLTemplateElement
	const toggle       = actions.querySelector<HTMLButtonElement>('[data-toggle-rows]')!
	let index          = body.rows.length
	partialSelections.set(table, partial)

	const plugin = new TableEdit({
		control: cell => cell.matches('[data-component-control]')
			? cell.querySelector<HTMLElement>(controlSelector)
			: null
	})
	tableByElement(table, { plugins: [plugin] })

	if (table.querySelector('input[type=file]') || template.content.querySelector('input[type=file]')) {
		const form = table.closest('form')
		if (form) form.enctype = 'multipart/form-data'
	}

	function insertRow(before: Element | null, focus = true)
	{
		const fragment = document.importNode(template.content, true)
		setRowIndex(fragment, table.dataset.rowToken!, String(++ index))
		const row = fragment.firstElementChild as HTMLTableRowElement
		for (const field of rowFields(row)) {
			initialValues.set(field, fieldValue(field))
		}
		body.insertBefore(fragment, before)
		numberRows(body, true)
		updateSelection()
		if (focus) rowFields(row)[0]?.focus()
	}

	function removeEmptyLastRow()
	{
		const last = body.rows[body.rows.length - 1]
		if (!last || !isEmptyNewRow(last)) return
		last.remove()
		partial.delete(last.querySelector<HTMLInputElement>(rowCheckbox)!)
		updateSelection()
	}

	function updateSelection(manual = false)
	{
		const checked = body.querySelectorAll<HTMLInputElement>(selection)
		const count   = checked.length
		const rows    = body.rows.length
		const mixed   = count > 0 && count < rows
		const pressed = mixed ? 'mixed' : String(count > 0)
		if (mixed || manual) partial.clear()
		if (mixed) {
			for (const checkbox of checked) partial.add(checkbox)
		}

		if (!rows) {
			columns.ariaExpanded = 'false'
		}
		headToggle.checked       = count > 0 && !mixed
		headToggle.disabled      = !rows
		headToggle.indeterminate = mixed
		toggle.disabled          = headToggle.disabled || (columns.ariaExpanded === 'false')
		toggle.ariaPressed       = pressed
		remove.inert = !count
		if (!count) return
		remove.textContent = (count === 1) ? removeOne : remove.dataset.removeRows!.replace('%count%', String(count))
	}

	function rotateSelection()
	{
		const checkboxes = [...body.querySelectorAll<HTMLInputElement>(rowCheckboxes)]
		const count      = checkboxes.filter(checkbox => checkbox.checked).length
		const restore    = !count && checkboxes.some(checkbox => partial.has(checkbox))
		for (const checkbox of checkboxes) {
			checkbox.checked = restore ? partial.has(checkbox) : (count < checkboxes.length)
		}
		updateSelection()
	}

	function updateLastRow(event: Event)
	{
		const field = event.target as Field
		if (!(field instanceof HTMLElement) || !field.matches(valueFieldSelector)) return
		const cell = field.closest(`#${CSS.escape(table.id)} > tbody > tr > [data-component-control]`)
		const row  = cell?.parentElement
		const last = body.rows[body.rows.length - 1]
		if (!(row instanceof HTMLTableRowElement) || !last) return
		initialValues.delete(field)
		if ((row === last) && rowHasValues(last)) {
			insertRow(null, false)
		}
		else if ((row === last.previousElementSibling) && !rowHasValues(row)) {
			removeEmptyLastRow()
		}
	}

	add.addEventListener('click', () => insertRow(body.firstElementChild))
	append.addEventListener('click', () => insertRow(null))
	columns.addEventListener('click', () => {
		const expanding      = columns.ariaExpanded === 'false'
		columns.ariaExpanded = String(expanding)
		toggle.disabled      = headToggle.disabled || !expanding
		revealColumns(expanding ? insertion : columns, columns)
	})
	body.addEventListener('click', event => {
		const target = event.target
		if (!(target instanceof HTMLElement) || (target.closest('table') !== table)) return
		const cell = target.closest('td')
		if (target.matches('[data-insert-row="last"]')) {
			insertRow(null)
			return
		}
		if (cell?.classList.contains('row-insertion')) {
			insertRow(cell.parentElement!.nextElementSibling)
			return
		}
		if (target !== cell || !cell.classList.contains('row-selection')) return
		const checkbox = cell.querySelector<HTMLInputElement>('input[type=checkbox]')
		checkbox?.click()
		checkbox?.focus()
	})
	body.addEventListener('input',     updateLastRow)
	body.addEventListener('change',    updateLastRow)
	table.addEventListener('focusout', event => {
		if (event.relatedTarget instanceof Node && table.contains(event.relatedTarget)) return
		removeEmptyLastRow()
	})
	body.addEventListener('change', event => {
		const checkbox = event.target
		if (
			(checkbox instanceof HTMLInputElement)
			&& checkbox.matches(rowCheckbox)
			&& (checkbox.closest('table') === table)
		) {
			updateSelection(true)
		}
	})
	headToggle.addEventListener('click', rotateSelection)
	headToggle.parentElement!.addEventListener('click', event => {
		if ((event.target === headToggle) || headToggle.disabled) return
		headToggle.click()
		headToggle.focus()
	})
	toggle.addEventListener('click', rotateSelection)
	remove.addEventListener('click', () => {
		for (const checkbox of body.querySelectorAll<HTMLInputElement>(selection)) {
			partial.delete(checkbox)
			checkbox.closest('tr')!.remove()
		}
		numberRows(body, false)
		updateSelection()
		const focusTarget = headToggle.disabled
			? append
			: ((columns.ariaExpanded === 'true') ? add : columns)
		focusTarget.focus()
	})
	updateSelection()
})
