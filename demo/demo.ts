import { RowNames } from '@itrocks/edit-components/row-names.js'
import type { Table } from '@itrocks/table/table.js'
import Prism        from 'prismjs/components/prism-core.min.js'
import 'prismjs/components/prism-clike.min.js'
import 'prismjs/components/prism-javascript.min.js'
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
	TableEdit: { module: 'table-edit', description: 'Relier le tableau à ses champs', support: true },
	ComponentControls: {
		module: 'component-controls', description: 'Activer le champ au clic sur la cellule', needs: ['TableEdit']
	},
	AdditionalColumns: { module: 'additional-columns', description: 'Replier les colonnes supplémentaires' },
	DynamicRows: { module: 'dynamic-rows', description: 'Gérer le modèle de ligne', support: true, value: 'dynamicRows' },
	AppendRow: {
		module: 'append-row', description: 'Ajouter une ligne en fin de tableau', needs: ['DynamicRows'],
		value: 'new AppendRow({ append: () => focusRow(dynamicRows.insert(null)) })'
	},
	AutomaticLastRow: {
		module: 'automatic-last-row', description: 'Prolonger le tableau à la saisie', needs: ['DynamicRows']
	},
	InsertRow: {
		module: 'insert-row', description: 'Insérer une ligne à un endroit précis', needs: ['DynamicRows'],
		value: 'new InsertRow({ inserted: focusRow })'
	},
	// Place DeleteRows last in its branch, next to its other dependency.
	DeleteRows: {
		module: 'delete-rows', description: 'Supprimer les lignes sélectionnées', needs: ['DynamicRows', 'RowSelection']
	},
	RowSelection: { module: 'row-selection', description: 'Sélectionner une ou plusieurs lignes' }
}

const copyButton = document.querySelector<HTMLButtonElement>('#copy')!
const copyStatus = document.querySelector<HTMLElement>('#copy-status')!
const error      = document.querySelector<HTMLElement>('#preview-error')!
const explicit   = new Set(['AppendRow', 'ComponentControls', 'DeleteRows'])
const options    = new Map<string, PluginOption>()
const people     = [
	['Nora Benali', 'Design', 'Lyon', 'Produit'],
	['Sacha Martin', 'Développement', 'Nantes', 'Tech'],
	['Camille Leroy', 'Recherche', 'Paris', 'Produit'],
	['Lou Bernard', 'Coordination', 'Lille', 'Opérations']
]
const source         = document.querySelector<HTMLElement>('#source-code')!
const sourceLanguage = document.querySelector<HTMLButtonElement>('#source-language')!
const table          = document.querySelector<HTMLTableElement>('#crew')!
const template       = document.querySelector<HTMLTemplateElement>('#crew-template')!

let editor: Table | undefined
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
						${extra.length ? `<span class="visually-hidden">Requiert aussi ${extra.join(', ')}</span>` : ''}
					</span>
				</span>
				<span class="automatic" hidden>Auto</span>
			</label>`
		const badge    = item.querySelector<HTMLSpanElement>('.automatic')!
		const children = plugin.support ? document.createElement('ul') : null
		const input    = item.querySelector<HTMLInputElement>('input')!
		input.disabled = Boolean(plugin.support)
		badge.id       = `automatic-${name}`
		badge.title    = 'Activé automatiquement'
		if (children) {
			children.setAttribute('aria-labelledby', `plugin-${name}`)
			item.append(children)
		}
		else {
			input.addEventListener('change', () => {
				if (!explicit.delete(name)) {
					explicit.add(name)
				}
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
	const language           = (sourceLanguage.ariaChecked === 'true') ? 'typescript' : 'javascript'
	const { imports, setup } = configuration(active, language)
	const displayed          = `${imports}\n\n${setup}\n`
	source.innerHTML         = Prism.highlight(displayed, Prism.languages[language], language)
	copyButton.textContent   = 'Copier'
	copyStatus.textContent   = ''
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

async function update()
{
	const current = ++ revision
	const active  = activePlugins()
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
		for (const row of table.tBodies[0].querySelectorAll('[data-default-row]')) {
			row.removeAttribute('data-default-row')
		}
		table.querySelector('[data-remove-rows]')!.textContent = 'Supprimer la ligne'
		editor = mount()
	}
	catch (exception) {
		if (current !== revision) return
		error.textContent = 'Impossible de mettre à jour le tableau.'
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

sourceLanguage.addEventListener('click', () => {
	sourceLanguage.ariaChecked = String(sourceLanguage.ariaChecked !== 'true')
	displayCode(activePlugins())
})

copyButton.addEventListener('click', async () => {
	try {
		await navigator.clipboard.writeText(source.textContent ?? '')
		copyButton.textContent = 'Copié'
		copyStatus.textContent = 'Code copié.'
	}
	catch {
		copyStatus.textContent = 'Copie indisponible. Sélectionnez le code pour le copier.'
		copyButton.textContent = 'Copie indisponible'
	}
})

createOptions()
seedTable()
update()
