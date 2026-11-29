import { Plugin }        from '@itrocks/plugin/plugin.js'
import { PluginOptions } from '@itrocks/plugin/plugin.js'
import { Table }         from '@itrocks/table/table.js'

class Options extends PluginOptions
{
	prepare?:  (fragment: DocumentFragment, index: number) => void
	renumber?: (rows: readonly HTMLTableRowElement[], inserting: boolean) => void
	template!: HTMLTemplateElement
}

export class DynamicRows extends Plugin<Table, Options>
{
	readonly onChange: (() => void)[] = []

	private index = 0

	get body()
	{
		return this.of.element.tBodies[0]
	}

	get last(): HTMLTableRowElement | undefined
	{
		return this.body.rows[this.body.rows.length - 1]
	}

	init()
	{
		this.index ||= this.body.rows.length
		this.of.onReset.push(() => { this.onChange.length = 0 })
	}

	insert(before: Element | null)
	{
		const fragment = document.importNode(this.options.template.content, true)
		const row      = fragment.firstElementChild as HTMLTableRowElement
		this.options.prepare?.(fragment, ++ this.index)
		this.body.insertBefore(fragment, before)
		this.changed(true)
		return row
	}

	remove(rows: readonly HTMLTableRowElement[])
	{
		for (const row of rows) {
			row.remove()
		}
		this.changed(false)
	}

	private changed(inserting: boolean)
	{
		this.options.renumber?.([...this.body.rows], inserting)
		for (const update of this.onChange) {
			update()
		}
	}

}
