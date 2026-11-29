import { Plugin } from '@itrocks/plugin/plugin.js'
import { Table }  from '@itrocks/table/table.js'

export class AdditionalColumns extends Plugin<Table>
{
	private button!: HTMLButtonElement

	private get expanded()
	{
		return this.button.ariaExpanded === 'true'
	}

	init()
	{
		const table = this.of.element
		const body  = table.tBodies[0]
		const head  = table.tHead!.rows[0]
		const rows  = body.rows
		this.button = head.querySelector<HTMLButtonElement>(':scope > .component-column-toggle > [aria-expanded]')!

		let lastRow: HTMLTableRowElement | undefined
		let append: Element | null | undefined

		// A table cell cannot span both the header and the body.
		const resize = () => {
			const first = this.button.parentElement!.getBoundingClientRect()
			const last  = lastRow?.getBoundingClientRect()
			const end   = append?.getClientRects().length
				? last?.top
				: last?.bottom
			this.button.style.blockSize = (end === undefined)
				? ''
				: (end - first.top) + 'px'
		}
		const sizes    = new ResizeObserver(resize)
		const update   = () => {
			if (lastRow) {
				sizes.unobserve(lastRow)
			}
			if (append) {
				sizes.unobserve(append)
			}
			lastRow = rows[rows.length - 1]
			append  = lastRow?.querySelector(':scope > .component-column-toggle > [data-insert-row=last]')
			if (lastRow) {
				sizes.observe(lastRow)
				if (append) {
					sizes.observe(append)
				}
			}
			else {
				this.button.ariaExpanded = 'false'
			}
			resize()
		}

		const changes = new MutationObserver(update)
		changes.observe(body, { childList: true })
		sizes.observe(table)
		this.of.onReset.push(() => {
			changes.disconnect()
			sizes.disconnect()
		})
		this.of.addEventListener(this.button, 'click', () => {
			this.button.ariaExpanded = String(!this.expanded)
			resize()
			const first = this.expanded
				? head.querySelector<HTMLElement>(':scope > [data-additional-column]')
				: null
			this.reveal(first ?? this.button)
		})
		update()
	}

	private reveal(first: HTMLElement)
	{
		for (let scroll = this.button.parentElement; scroll; scroll = scroll.parentElement) {
			if (
				(scroll.scrollWidth <= scroll.clientWidth)
				|| !/^(auto|overlay|scroll)$/.test(getComputedStyle(scroll).overflowX)
			) continue
			const left        = scroll.getBoundingClientRect().left + scroll.clientLeft
			const right       = left + scroll.clientWidth
			const firstBounds = first.getBoundingClientRect()
			const lastBounds  = this.button.getBoundingClientRect()
			const start       = Math.min(firstBounds.left, lastBounds.left)
			const end         = Math.max(firstBounds.right, lastBounds.right)
			const offset      = (end > right) ? (end - right) : Math.min(0, start - left)
			if (offset) {
				scroll.scrollBy({ behavior: 'instant', left: offset })
			}
		}
	}

}
