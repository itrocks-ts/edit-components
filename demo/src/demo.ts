import { RowNames } from '@itrocks/edit-components/row-names.js'
import type { Table } from '@itrocks/table/table.js'
import Prism        from 'prismjs/components/prism-core.min.js'
import 'prismjs/components/prism-clike.min.js'
import 'prismjs/components/prism-javascript.min.js'
import 'prismjs/components/prism-markup.min.js'
import 'prismjs/components/prism-typescript.min.js'

type CatalogEntry = {
	description: string,
	module:      string,
	needs?:      string[],
	support?:    boolean,
	value?:      string
}

type Language = 'javascript' | 'typescript'

type PluginOption = {
	badge:    HTMLSpanElement,
	children: HTMLUListElement | null,
	input:    HTMLInputElement,
	item:     HTMLLIElement,
	parent?:  string
}

Prism.manual = true

const catalog: Record<string, CatalogEntry> = {
	AdditionalColumns: { module: 'additional-columns', description: 'Show or hide additional columns' },
	TableEdit: { module: 'table-edit', description: 'Enable cell editing', support: true },
	ComponentControls: {
		module: 'component-controls', description: 'Focus the field when its cell is clicked', needs: ['TableEdit']
	},
	DynamicRows: { module: 'dynamic-rows', description: 'Manage rows using a template', support: true, value: 'dynamicRows' },
	AppendRow: {
		module: 'append-row', description: 'Add a row at the end of the table', needs: ['DynamicRows'],
		value: 'new AppendRow({ append: () => focusRow(dynamicRows.insert(null)) })'
	},
	AutomaticLastRow: {
		module: 'automatic-last-row', description: 'Add a row automatically as you edit', needs: ['DynamicRows']
	},
	InsertRow: {
		module: 'insert-row', description: 'Insert a row at a specific position', needs: ['DynamicRows'],
		value: 'new InsertRow({ inserted: focusRow })'
	},
	// Place DeleteRows last in its branch, next to its other dependency.
	DeleteRows: {
		module: 'delete-rows', description: 'Delete the selected rows', needs: ['DynamicRows', 'RowSelection']
	},
	RowSelection: { module: 'row-selection', description: 'Select one or more rows' }
}

const copyButton = document.querySelector<HTMLButtonElement>('#copy')!
const copyStatus = document.querySelector<HTMLElement>('#copy-status')!
const error      = document.querySelector<HTMLElement>('#preview-error')!
const options    = new Map<string, PluginOption>()
const people     = [
	['Nora Benali', 'Design', 'Lyon', 'Product'],
	['Sacha Martin', 'Development', 'Nantes', 'Tech'],
	['Camille Leroy', 'Research', 'Paris', 'Product'],
	['Lou Bernard', 'Coordination', 'Lille', 'Operations']
]
const selectable     = Object.keys(catalog).filter(name => !catalog[name].support)
const parameters     = new URLSearchParams(location.search)
const codeLanguageKey = 'programmingLanguage'
const selection      = parameters.get('plugins')?.split(',')
const explicit       = new Set(selection
	? selectable.filter(name => selection.includes(name))
	: ['AppendRow', 'ComponentControls', 'DeleteRows'])
const source         = document.querySelector<HTMLElement>('#source-code')!
const sourceFile     = document.querySelector<HTMLElement>('#source-file')!
const sourceLanguage = document.querySelector<HTMLFieldSetElement>('#source-language')!
const htmlLanguage   = sourceLanguage.querySelector<HTMLInputElement>('[value=html]')!
const tsLanguage     = sourceLanguage.querySelector<HTMLInputElement>('[value=ts]')!
const table          = document.querySelector<HTMLTableElement>('#crew')!
const template       = document.querySelector<HTMLTemplateElement>('#crew-template')!
const exampleMarkup = table.outerHTML + "\n" + template.outerHTML
const toggle         = document.querySelector<HTMLInputElement>('#toggle-plugins')!
const variantLink    = document.querySelector<HTMLAnchorElement>('#variant-link')!
const variantStatus  = document.querySelector<HTMLElement>('#variant-status')!

let variantFeedback: Animation | undefined

let editor: Table | undefined
let partialSelection: ReadonlySet<string> | undefined
let revision = 0

function activePlugins()
{
	const active = new Set<string>()
	const include = (name: string) => {
		if (active.has(name)) return
		for (const dependency of catalog[name].needs ?? []) {
			include(dependency)
		}
		active.add(name)
	}
	for (const name of Object.keys(catalog)) {
		if (explicit.has(name)) {
			include(name)
		}
	}
	return active
}

function alignEntries(separator: string, ...entries: [left: string, right: string][])
{
	const width = Math.max(...entries.map(([left]) => left.length))
	return entries.map(([left, right]) => left.padEnd(width) + separator + right)
}

function configuration(active: ReadonlySet<string>, language: Language = 'javascript')
{
	const typed = language === 'typescript'
	const query = (type: string, selector: string) => typed
		? `document.querySelector<${type}>('${selector}')!`
		: `document.querySelector('${selector}')`

	const modules: Record<string, string> = { 'table.js': 'tableByElement' }

	const pluginNames = [...active].sort()
	const setup       = alignEntries(' = ',
		['const table', query('HTMLTableElement', '#crew')],
		['table.dataset.plugins', `'${pluginNames.join(' ')}'`],
		['const actions', typed
			? "table.querySelector<HTMLButtonElement>('[data-row-actions]')!"
			: "table.querySelector('[data-row-actions]')"]
	)
	if (active.has('AdditionalColumns')) {
		setup.push(
			"actions.setAttribute('aria-expanded', actions.getAttribute('aria-expanded') ?? 'false')"
		)
	}
	else {
		setup.push("actions.removeAttribute('aria-expanded')")
	}
	for (const name of pluginNames) {
		modules[`${catalog[name].module}.js`] = name
	}
	if (active.has('DynamicRows')) {
		const [prepare, renumber] = alignEntries(' => ',
			['(fragment, index)', 'names.prepare(fragment, index),'],
			['(rows, inserting)', 'names.renumber(rows, inserting),']
		)
		modules['row-names.js'] = 'RowNames'
		setup.push(
			'',
			...alignEntries(' = ',
				['const names', `new RowNames(table.dataset.rowToken${typed ? '!' : ''})`],
				['const dynamicRows', 'new DynamicRows({']
			),
			...alignEntries(' ',
				['\tprepare:', prepare],
				['\trenumber:', renumber],
				['\ttemplate:', query('HTMLTemplateElement', '#crew-template')]
			),
			'})'
		)
	}
	if (active.has('AppendRow') || active.has('InsertRow')) {
		const row   = typed ? '(row: HTMLTableRowElement)' : 'row'
		const input = typed
			? "row.querySelector<HTMLInputElement>('input[type=text]')"
			: "row.querySelector('input[type=text]')"
		setup.push('', `const focusRow = ${row} => ${input}?.focus()`)
	}
	const plugins = pluginNames.map(name => catalog[name].value ?? name)
	if (plugins.length) {
		setup.push('', 'const editor = tableByElement(table, {', '\tplugins: [',
			plugins.map(plugin => '\t\t' + plugin).join(',\n'), '\t]', '})')
	}
	else {
		setup.push('', 'const editor = tableByElement(table)')
	}
	const width   = Math.max(...Object.values(modules).map(name => name.length))
	const imports = Object.keys(modules).sort().map(module => {
		const name    = modules[module]
		const padding = ' '.repeat(width - name.length + 1)
		return `import { ${name} }${padding}from '@itrocks/edit-components/${module}'`
	})
	return { imports: imports.join('\n'), setup: setup.join('\n') }
}

function createOptions()
{
	const root = document.querySelector<HTMLUListElement>('#plugin-options')!
	for (const [name, plugin] of Object.entries(catalog)) {
		const needs  = plugin.needs ?? []
		const parent = needs.find(dependency => catalog[dependency].support)
		const extra  = needs.filter(dependency => dependency !== parent)
		const item   = document.createElement('li')
		item.dataset.plugin = name
		if (extra.length) {
			item.dataset.requires = extra.join(' ')
		}
		item.innerHTML = `
			<label>
				<input type="checkbox" aria-labelledby="plugin-${name}" aria-describedby="description-${name}">
				<span>
					<span id="plugin-${name}" class="plugin-name">${name}</span>
					<span id="description-${name}" class="description">
						${plugin.description}
						${extra.length ? `<span class="visually-hidden">Also requires ${extra.join(', ')}</span>` : ''}
					</span>
				</span>
				<span class="automatic" hidden>Auto</span>
			</label>`
		const badge    = item.querySelector<HTMLSpanElement>('.automatic')!
		const children = plugin.support ? document.createElement('ul') : null
		const input    = item.querySelector<HTMLInputElement>('input')!
		input.disabled = Boolean(plugin.support)
		badge.id       = `automatic-${name}`
		badge.title    = 'Enabled automatically'
		if (children) {
			children.setAttribute('aria-labelledby', `plugin-${name}`)
			item.append(children)
		}
		else {
			input.addEventListener('change', () => {
				if (!explicit.delete(name)) {
					explicit.add(name)
				}
				updateVariant(true)
				update()
			})
		}
		options.set(name, { badge, children, input, item, parent })
	}
	for (const { item, parent } of options.values()) {
		const list = parent ? options.get(parent)!.children! : root
		list.append(item)
	}
}

function displayCode(active: ReadonlySet<string>)
{
	if (htmlLanguage.checked) {
		sourceFile.textContent = 'components.html'
		source.innerHTML = Prism.highlight(exampleMarkup, Prism.languages.markup, 'markup')
	}
	else {
		const language           = tsLanguage.checked ? 'typescript' : 'javascript'
		const { imports, setup } = configuration(active, language)
		const displayed          = `${imports}\n\n${setup}\n`
		source.innerHTML         = Prism.highlight(displayed, Prism.languages[language], language)
		sourceFile.textContent = (language === 'typescript') ? 'components.ts' : 'components.js'
	}
	copyButton.textContent = 'Copy'
	copyStatus.textContent = ''
}

function seedTable()
{
	const names = new RowNames(table.dataset.rowToken!)
	for (const [index, values] of people.entries()) {
		const fragment = document.importNode(template.content, true)
		const number   = index + 1
		names.prepare(fragment, number)
		fragment.querySelector<HTMLInputElement>('input[type=hidden]')!.value = String(number)
		for (const [column, input] of [...fragment.querySelectorAll<HTMLInputElement>('input[type=text]')].entries()) {
			input.value = values[column]
		}
		table.tBodies[0].append(fragment)
	}
}

function togglePlugins()
{
	const count = activePlugins().size
	const all   = count === options.size
	if (count && !all) {
		partialSelection = new Set(explicit)
	}
	const selection =
		all ? [] :
		(!count && partialSelection) ? partialSelection :
		selectable
	explicit.clear()
	for (const name of selection) {
		explicit.add(name)
	}
	updateVariant(true)
	void update()
}

function updateVariant(syncLocation = false)
{
	const plugins = [...explicit].sort().join(',')
	const url     = new URL(variantLink.href)
	url.searchParams.set('plugins', plugins)
	url.searchParams.delete('lang')
	variantLink.href = url.href
	if (!syncLocation) return

	const page = new URL(location.href)
	page.searchParams.set('plugins', plugins)
	page.searchParams.delete('lang')
	history.replaceState(history.state, '', page)
	window.frameElement?.dispatchEvent(new CustomEvent('demo-variant', {
		detail: { hash: url.hash, search: page.search }
	}))
}

async function copyVariant(event: MouseEvent)
{
	if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
	event.preventDefault()
	let message
	try {
		await navigator.clipboard.writeText(variantLink.href)
		message = 'Link copied'
	}
	catch {
		message = 'Could not copy the link'
	}
	variantFeedback?.cancel()
	variantStatus.textContent = message
	variantFeedback = variantStatus.animate([{ opacity: 1 }, { opacity: 0 }], {
		delay: 3000, duration: 180, fill: 'both'
	})
	variantFeedback.onfinish = () => { variantStatus.textContent = '' }
}

async function update()
{
	const current = ++ revision
	const active  = activePlugins()
	toggle.checked       = active.size === options.size
	toggle.indeterminate = (active.size > 0) && !toggle.checked
	for (const [name, { badge, input }] of options) {
		const automatic = active.has(name) && !explicit.has(name)
		input.checked = active.has(name)
		badge.hidden  = !automatic
		input.setAttribute('aria-describedby', automatic ? `description-${name} ${badge.id}` : `description-${name}`)
	}

	displayCode(active)
	error.hidden = true

	// A JavaScript module mounts the preview regardless of the selected source language.
	const { imports, setup } = configuration(active)
	const code               = `${imports}\n\nexport function mount() {\n${setup}\nreturn editor\n}\n`
	const url                = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
	table.setAttribute('aria-busy', 'true')
	try {
		const { mount }: { mount: () => Table } = await import(url)
		if (current !== revision) return
		for (const cleanup of editor?.onReset ?? []) {
			cleanup.call(editor)
		}
		table.querySelector('[data-remove-rows]')!.textContent = 'Delete row'
		editor = mount()
	}
	catch (exception) {
		if (current !== revision) return
		error.textContent = 'Could not update the table.'
		error.hidden = false
		console.error(exception)
	}
	finally {
		URL.revokeObjectURL(url)
		if (current === revision) {
			table.removeAttribute('aria-busy')
		}
	}
}

function applyCodeLanguage(value: string | null)
{
	const selected = ((value === 'ts') || (value === 'html')) ? value : 'js'
	for (const option of sourceLanguage.querySelectorAll<HTMLInputElement>('input')) {
		option.checked = option.value === selected
	}
}

function readCodeLanguage()
{
	try {
		applyCodeLanguage(localStorage.getItem(codeLanguageKey))
	}
	catch {
		// Use the current selection when browser storage is unavailable.
	}
}

sourceLanguage.addEventListener('change', event => {
	if (!(event.target instanceof HTMLInputElement)) return
	try {
		localStorage.setItem(codeLanguageKey, event.target.value)
	}
	catch {
		// The selector still works when browser storage is unavailable.
	}
	displayCode(activePlugins())
})
window.addEventListener('storage', event => {
	if ((event.storageArea !== localStorage) || ((event.key !== codeLanguageKey) && (event.key !== null))) return
	readCodeLanguage()
	displayCode(activePlugins())
})

copyButton.addEventListener('click', async () => {
	try {
		await navigator.clipboard.writeText(source.textContent ?? '')
		copyButton.textContent = 'Copied'
		copyStatus.textContent = 'Code copied.'
	}
	catch {
		copyStatus.textContent = 'Select the code to copy it manually.'
		copyButton.textContent = 'Copy unavailable'
	}
})

createOptions()
seedTable()
toggle.addEventListener('change', togglePlugins)
variantLink.addEventListener('click', copyVariant)
readCodeLanguage()
updateVariant(parameters.has('lang'))
void update()
