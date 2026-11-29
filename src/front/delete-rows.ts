import { Plugin }       from '@itrocks/plugin/plugin.js'
import { Table }        from '@itrocks/table/table.js'
import { DynamicRows }  from './dynamic-rows.js'
import { RowSelection } from './row-selection.js'

export class DeleteRows extends Plugin<Table>
{

	private singular?: string

	init()
	{
		const table     = this.of.element
		const rows      = this.of.plugins.DynamicRows as DynamicRows
		const selection = this.of.plugins.RowSelection as RowSelection
		const button    = table.tFoot!.querySelector<HTMLButtonElement>('[data-remove-rows]')!
		const singular  = this.singular ??= button.textContent!

		const update = () => {
			const count = selection.selected().length
			button.inert = !count
			if (count) {
				button.textContent = (count === 1)
					? singular
					: button.dataset.removeRows!.replace('%count%', String(count))
			}
		}
		selection.onChange.push(update)
		this.of.addEventListener(button, 'click', () => rows.remove(selection.selected()))
		update()
	}

}
