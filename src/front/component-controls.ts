import { Plugin }          from '@itrocks/plugin/plugin.js'
import { TableEdit }       from '@itrocks/table/edit.js'
import { Table }           from '@itrocks/table/table.js'
import { controlSelector } from './fields.js'

export class ComponentControls extends Plugin<Table>
{

	init()
	{
		const table    = this.of.element
		const editor   = this.of.plugins.TableEdit as TableEdit
		const template = table.nextElementSibling
		editor.options.control = cell => cell.matches('[data-component-control]')
			? cell.querySelector<HTMLElement>(controlSelector)
			: null

		if (
			table.querySelector('input[type=file]')
			|| ((template instanceof HTMLTemplateElement) && template.content.querySelector('input[type=file]'))
		) {
			const form = table.closest('form')
			if (form) {
				form.enctype = 'multipart/form-data'
			}
		}
	}

}
