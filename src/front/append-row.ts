import { Plugin }        from '@itrocks/plugin/plugin.js'
import { PluginOptions } from '@itrocks/plugin/plugin.js'
import { Table }         from '@itrocks/table/table.js'

class Options extends PluginOptions
{
	append?: () => void
}

export class AppendRow extends Plugin<Table, Options>
{

	init()
	{
		const table = this.of.element

		this.of.addEventListener(table, 'click', event => {
			const target = event.target
			if (
				(target instanceof Element)
				&& target.matches('[data-insert-row="last"]')
				&& (target.closest('table') === table)
				&& target.getClientRects().length
			) {
				this.options.append?.()
			}
		})
	}

}
