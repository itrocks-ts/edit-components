import { rowIdentifier } from './fields.js'

export class RowNames
{

	constructor(private readonly token: string) {}

	prepare(fragment: DocumentFragment, index: number)
	{
		this.replaceToken(fragment, String(index))
	}

	renumber(rows: readonly HTMLTableRowElement[], inserting: boolean)
	{
		const positions = rows.map((row, index) => ({ number: String(index + 1), row }))
		// Move field names into freed positions, keeping radio groups separate.
		if (inserting) {
			positions.reverse()
		}
		for (const { number, row } of positions) {
			const id    = row.querySelector<HTMLInputElement>(rowIdentifier)!
			const check = row.querySelector<HTMLInputElement>(':scope > .row-selection > input[type=checkbox]')!
			const from  = id.name.slice(0, -2)
			const to    = from.replace(/\d+\.$/, number + '.')
			// Keep DOM IDs stable for controls that are already active.
			if (from !== to) {
				this.renameFields(row, from, to)
			}
			check.setAttribute('aria-label', check.getAttribute('aria-label')!.replace(/\d+$/, number))
		}
	}

	private renameFields(root: DocumentFragment | HTMLElement, from: string, to: string)
	{
		for (const element of root.querySelectorAll('[name], [data-field-name], template')) {
			for (const attribute of ['name', 'data-field-name']) {
				const value = element.getAttribute(attribute)
				if (value?.startsWith(from)) {
					element.setAttribute(attribute, to + value.slice(from.length))
				}
			}
			if (element instanceof HTMLTemplateElement) {
				this.renameFields(element.content, from, to)
			}
		}
	}

	private replaceToken(fragment: DocumentFragment, index: string)
	{
		for (const element of fragment.querySelectorAll('*')) {
			for (const attribute of element.attributes) {
				if (attribute.value.includes(this.token)) {
					attribute.value = attribute.value.replaceAll(this.token, index)
				}
			}
			if (element instanceof HTMLTemplateElement) {
				this.replaceToken(element.content, index)
			}
		}
	}

}
