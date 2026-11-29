import { Plugin } from '@itrocks/plugin/plugin.js'
import { Table }  from '@itrocks/table/table.js'

const checkbox          = '.row-selection > input[type=checkbox]'
const partialSelections = new WeakMap<HTMLTableElement, Set<HTMLInputElement>>()

export class RowSelection extends Plugin<Table>
{
	readonly onChange: (() => void)[] = []

	private footer!: HTMLTableSectionElement
	private head!:   HTMLInputElement
	private partial  = new Set<HTMLInputElement>()
	private toggle!: HTMLButtonElement

	private get body()
	{
		return this.of.element.tBodies[0]
	}

	init()
	{
		const table = this.of.element
		this.footer = table.tFoot!
		this.head   = table.tHead!.querySelector<HTMLInputElement>('[data-toggle-rows]')!
		this.toggle = this.footer.querySelector<HTMLButtonElement>('[data-toggle-rows]')!
		partialSelections.set(table, this.partial)
		this.of.onReset.push(() => partialSelections.delete(table))

		this.of.addEventListener(this.body, 'change', event => {
			const target = event.target
			if ((target instanceof Element) && target.matches(checkbox) && (target.closest('table') === table)) {
				this.update(true)
			}
		})
		this.of.addEventListener(this.body, 'click', event => {
			const cell = event.target
			if (!(cell instanceof Element) || !cell.matches('td.row-selection') || (cell.closest('table') !== table)) {
				return
			}
			const input = cell.querySelector<HTMLInputElement>('input[type=checkbox]')!
			input.click()
		})
		this.of.addEventListener(this.head, 'click', () => this.rotate())
		this.of.addEventListener(this.head.parentElement!, 'click', event => {
			if ((event.target === this.head) || this.head.disabled) return
			this.head.click()
		})
		this.of.addEventListener(this.toggle, 'click', () => this.rotate())

		this.alignFooter()
		const changes = new MutationObserver(() => this.update())
		changes.observe(this.body, { childList: true })
		this.of.onReset.push(() => changes.disconnect())
		this.update()
	}

	selected()
	{
		return [...this.body.querySelectorAll<HTMLInputElement>(`:scope > tr > ${checkbox}:checked`)]
			.map(input => input.closest('tr')!)
	}

	private alignFooter()
	{
		const actions = this.toggle.closest('td')?.previousElementSibling
		const heading = this.head.closest<HTMLTableCellElement>('th, td')
		if (!(actions instanceof HTMLTableCellElement) || (actions.cellIndex !== 0) || !heading) return

		const fallback = actions.colSpan
		const cells    = Array.from((heading.parentElement as HTMLTableRowElement).cells).slice(0, heading.cellIndex)
		const align    = () => {
			const span = heading.getClientRects().length
				? cells.reduce((total, cell) => total + (cell.getClientRects().length ? cell.colSpan : 0), 0)
				: fallback
			if (span && (actions.colSpan !== span)) {
				actions.colSpan = span
			}
		}
		const sizes = new ResizeObserver(align)
		for (const cell of [...cells, heading]) {
			sizes.observe(cell)
		}
		this.of.onReset.push(() => {
			sizes.disconnect()
			actions.colSpan = fallback
		})
		align()
	}

	private rotate()
	{
		const inputs  = [...this.body.querySelectorAll<HTMLInputElement>(`:scope > tr > ${checkbox}`)]
		const count   = inputs.filter(input => input.checked).length
		const restore = !count && this.partial.size > 0
		for (const input of inputs) {
			input.checked = restore
				? this.partial.has(input)
				: (count < inputs.length)
		}
		this.update()
	}

	private update(manual = false)
	{
		const checked = this.body.querySelectorAll<HTMLInputElement>(`:scope > tr > ${checkbox}:checked`)
		const count   = checked.length
		const rows    = this.body.rows.length
		const mixed   = (count > 0) && (count < rows)
		const pressed = mixed
			? 'mixed'
			: String(count > 0)

		if (mixed || manual) {
			this.partial.clear()
		}
		for (const input of this.partial) {
			if (!this.body.contains(input)) {
				this.partial.delete(input)
			}
		}
		if (mixed) {
			for (const input of checked) {
				this.partial.add(input)
			}
		}

		this.footer.classList.toggle('has-selection', count > 0)
		this.head.checked       = (count > 0) && !mixed
		this.head.disabled      = !rows
		this.head.indeterminate = mixed
		this.toggle.disabled    = !rows
		this.toggle.ariaPressed = pressed
		for (const update of this.onChange) {
			update()
		}
	}

}

window.addEventListener('pagehide', () => {
	for (const table of document.querySelectorAll('table')) {
		partialSelections.get(table)?.clear()
	}
})
