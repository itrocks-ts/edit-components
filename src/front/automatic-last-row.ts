import { Plugin }          from '@itrocks/plugin/plugin.js'
import { Table }           from '@itrocks/table/table.js'
import { DynamicRows }     from './dynamic-rows.js'
import { controlSelector } from './fields.js'
import { rowIdentifier }   from './fields.js'

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement

const editors    = new WeakMap<HTMLTableElement, AutomaticLastRow>()
const field      = ':is(input, select, textarea)[name]:not(:disabled, [data-form-action])'
const inputField = `:is(${controlSelector}):not([data-form-action])`

function fieldValue(field: Field)
{
	if (field instanceof HTMLInputElement) {
		switch (field.type) {
			case 'checkbox':
			case 'radio':
				return field.checked ? field.value : null
			case 'file':
				return field.files?.length ?? 0
		}
	}
	if (field instanceof HTMLSelectElement && field.multiple) {
		return [...field.selectedOptions].map(option => option.value)
	}
	return field.value
}

function rowValues(row: HTMLTableRowElement)
{
	const prefix  = row.querySelector<HTMLInputElement>(rowIdentifier)!.name.slice(0, -2)
	const fields  = [...row.querySelectorAll<Field>(`:scope > [data-component-control] ${field}`)]
	const pending = [...row.querySelectorAll('table')].flatMap(table => editors.get(table)?.trailingDefaults() ?? [])
	return JSON.stringify(fields
		.filter(field => !pending.some(row => row.contains(field)))
		.map(field => [
			field.name.startsWith(prefix) ? field.name.slice(prefix.length) : field.name,
			fieldValue(field),
			field.validity.badInput
		]))
}

export class AutomaticLastRow extends Plugin<Table>
{
	private defaults!: string
	private rows!:     DynamicRows

	init()
	{
		const table   = this.of.element
		this.rows     = this.of.plugins.DynamicRows as DynamicRows
		this.defaults = rowValues(this.rows.options.template.content.firstElementChild as HTMLTableRowElement)
		editors.set(table, this)
		this.of.onReset.push(() => editors.delete(table))

		this.rows.onChange.push(() => this.updateMarker())
		this.updateMarker()
		this.of.addEventListener(this.rows.body, 'focusin', event => this.updateRow(event.target, false))
		this.of.addEventListener(this.rows.body, 'input',   event => this.updateRow(event.target, true))
		this.of.addEventListener(this.rows.body, 'change',  event => this.updateRow(event.target, true))
		this.of.addEventListener(table, 'focusout', event => {
			if (!(event.relatedTarget instanceof Node) || !table.contains(event.relatedTarget)) {
				this.removeLast()
			}
		})

		// Object controls write their hidden ID programmatically.
		const observer = new MutationObserver(changes => {
			for (const { target } of changes) {
				if ((target instanceof HTMLInputElement) && (target.type === 'hidden')) {
					this.updateRow(target, true)
				}
			}
		})
		observer.observe(this.rows.body, { attributeFilter: ['value'], subtree: true })
		this.of.onReset.push(() => observer.disconnect())
	}

	purge(formData: FormData)
	{
		for (const row of this.trailingDefaults()) {
			for (const field of row.querySelectorAll('[name]')) {
				formData.delete(field.getAttribute('name')!)
			}
		}
	}

	trailingDefaults()
	{
		const rows: HTMLTableRowElement[] = []
		for (const row of [...this.rows.body.rows].reverse()) {
			if (!this.canPurge(row)) break
			rows.push(row)
		}
		return rows
	}

	private canPurge(row: HTMLTableRowElement)
	{
		return !row.querySelector<HTMLInputElement>(rowIdentifier)!.value && this.hasDefaults(row)
	}

	private hasDefaults(row: HTMLTableRowElement)
	{
		return rowValues(row) === this.defaults
	}

	private removeLast()
	{
		const last = this.rows.last
		if (last && this.canPurge(last)) {
			this.rows.remove([last])
		}
	}

	private updateMarker()
	{
		const last = this.rows.last
		last?.toggleAttribute('data-default-row', this.canPurge(last))
	}

	private updateRow(target: EventTarget | null, editing: boolean)
	{
		const last     = this.rows.last
		const selector = editing ? field : inputField
		if (!(target instanceof Element) || !target.matches(selector) || !last) return

		const cell = target.closest(`${this.of.selector} > tbody > tr > [data-component-control]`)
		const row  = cell?.parentElement
		if (row === last) {
			if (this.hasDefaults(last)) {
				last.toggleAttribute('data-default-row', !last.querySelector<HTMLInputElement>(rowIdentifier)!.value)
			}
			else {
				last.removeAttribute('data-default-row')
				this.rows.insert(null)
			}
		}
		else if (
			editing
			&& (row instanceof HTMLTableRowElement)
			&& (row === last.previousElementSibling)
			&& this.hasDefaults(row)
		) {
			this.removeLast()
		}
	}

}

document.addEventListener('formdata', event => {
	const form = event.target
	if (!(form instanceof HTMLFormElement)) return
	for (const table of form.querySelectorAll('table')) {
		editors.get(table)?.purge(event.formData)
	}
}, true)
