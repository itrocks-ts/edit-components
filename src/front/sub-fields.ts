import { controlSelector } from './fields.js'
import { RowNames }        from './row-names.js'

function focusFirst(controls: NodeListOf<HTMLElement>, button: HTMLButtonElement)
{
	for (const control of controls) {
		if (control.closest('[data-read-only]') || control.hasAttribute('readonly')) continue
		control.focus()
		if (document.activeElement === control) return

		// A rich editor may replace a hidden control after its browser module has loaded.
		const field    = control.closest('li')!
		const observer = new MutationObserver(() => {
			const editor = field.querySelector<HTMLElement>('[contenteditable="true"], textarea:not([hidden])')
			editor?.focus()
			if (document.activeElement === editor) observer.disconnect()
		})
		observer.observe(field, { attributes: true, childList: true, subtree: true })
		button.addEventListener('blur', () => observer.disconnect(), { once: true })
		return
	}
}

export function subFields(add: HTMLElement)
{
	const button     = add.querySelector('button')!
	const collection = add.dataset.collection!
	const list       = add.parentElement!
	const names      = new RowNames(add.dataset.rowToken!)
	const template   = add.querySelector('template')!
	const items      = () => Array.from(list.children).filter((element): element is HTMLElement =>
		(element instanceof HTMLElement) && (element.dataset.collection === collection) && !!element.dataset.index
	)
	let   serial     = items().filter(item => item.matches('.component-remove')).length

	if (template.content.querySelector('input[type=file]')) {
		const form = add.closest('form')
		if (form) {
			form.enctype = 'multipart/form-data'
		}
	}

	button.addEventListener('click', () => {
		const fragment = document.importNode(template.content, true)
		names.prepare(fragment, ++ serial)
		const controls = fragment.querySelectorAll<HTMLElement>(controlSelector)
		add.before(fragment)
		renumber()
		focusFirst(controls, button)
	})

	list.addEventListener('click', event => {
		if (!(event.target instanceof Element) || !event.target.matches('[data-remove-component]')) return
		const remove = event.target.closest<HTMLElement>('.component-remove')!
		if (remove.dataset.collection !== collection) return
		for (const item of items()) {
			if (item.dataset.index === remove.dataset.index) {
				item.remove()
			}
		}
		renumber()
		button.focus()
	})

	function renumber()
	{
		let index = 1
		for (const item of items()) {
			const previous = item.dataset.index
			item.dataset.index = String(index)
			if (previous !== item.dataset.index) {
				names.renameFields(item, collection + '.' + previous + '.', collection + '.' + index + '.')
			}
			if (item.matches('.component-remove')) {
				index ++
			}
		}
	}
}
