import { Plugin }        from '@itrocks/plugin/plugin.js'
import { PluginOptions } from '@itrocks/plugin/plugin.js'
import { Table }         from '@itrocks/table/table.js'
import { DynamicRows }   from './dynamic-rows.js'

class Options extends PluginOptions
{
	inserted?: (row: HTMLTableRowElement) => void
}

export class InsertRow extends Plugin<Table, Options>
{

	init()
	{
		const table = this.of.element
		const rows  = this.of.plugins.DynamicRows as DynamicRows
		const first = table.tHead!.querySelector<HTMLButtonElement>('[data-insert-row="first"]')!

		const insert = (before: Element | null) => {
			const row = rows.insert(before)
			this.options.inserted?.(row)
		}
		this.of.addEventListener(first, 'click', () => insert(rows.body.firstElementChild))
		this.of.addEventListener(rows.body, 'click', event => {
			const target = event.target
			if (!(target instanceof Element) || (target.closest('table') !== table)) return
			const cell = target.closest('td.row-insertion')
			if (cell) {
				insert(cell.parentElement!.nextElementSibling)
			}
		})
	}

}
