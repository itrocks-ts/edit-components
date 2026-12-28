const assert = require('node:assert/strict')
const test = require('node:test')
const { controlField, numberControl, textControl } = require('@itrocks/form-controls')
const { EDIT, HTML, setPropertyTypeTransformer } = require('@itrocks/transformer')
const { editComponents, outputComponents } = require('@itrocks/edit-components')
const { SubFields } = require('@itrocks/property-view')
const { ReadOnly } = require('@itrocks/read-only')
const { Row } = require('./fixture')

setPropertyTypeTransformer(Number, HTML, EDIT, (value, target, property, scope) =>
	numberControl(value, controlField(target, property, scope))
)
setPropertyTypeTransformer(String, HTML, EDIT, (value, target, property, scope) =>
	textControl(value, controlField(target, property, scope))
)

test('renders one-based sorted rows with editable fields, row ids and an empty row template', async () => {
	const later = Object.assign(new Row, { label: 'Later', order: 10, id: 14 })
	const first = Object.assign(new Row, { label: 'First', order: 2, id: 12 })
	const rows = [later, first]
	const field = { caption: 'Lines', id: 'lines', name: 'lines' }
	const html = await editComponents(rows, Row, field)

	assert.match(html, /<label id="lines-label">Lines<\/label>/)
	assert.match(html, /aria-labelledby="lines-label"/)
	assert.match(html, /type="checkbox" data-form-action aria-label="Select row 1"/)
	assert.match(html, /<th class="row-selection" data-additional-column[^>]*>\s*<input type="checkbox" data-toggle-rows/)
	assert.match(html, /<th class="component-column-toggle"[^>]*>\s*<button[^>]*aria-expanded="false"/)
	assert.match(html,
		/<\/td>\s*<td class="row-selection" data-additional-column>\s*<input[^>]*aria-label="Select row 1"/)
	assert.match(html, /<td class="form-control" data-component-control[^>]*><input[^>]*name="lines\.1\.label"/)
	assert.match(html, /<tfoot class="component-actions">\s*<tr>\s*<td colspan="3">\s*<button[^>]*data-remove-rows/)
	assert.match(html, /<\/td>\s*<td class="row-selection" data-additional-column>\s*<button[^>]*id="lines-toggle-rows"/)
	assert.match(html, /type="button" data-remove-rows="Delete %count% rows" inert>Delete 1 row<\/button>/)
	assert.match(html, /data-insert-row="after" aria-label="Insert row after"/)
	assert.equal((html.match(/class="row-insertion" data-additional-column/g) ?? []).length, rows.length + 2)
	assert.equal((html.match(/data-insert-row="after"/g) ?? []).length, rows.length + 1)
	assert.equal((html.match(/<td class="component-column-toggle">\s*<button[^>]*data-insert-row="last"/g) ?? []).length,
		rows.length + 1)
	assert.match(html, /name="lines\.1\.id" value="12"/)
	assert.match(html, /name="lines\.2\.id" value="14"/)
	assert.match(html, /name="lines\.1\.label"[^>]*value="First"/)
	assert.match(html, /name="lines\.2\.order"[^>]*value="10"/)
	assert.match(html, /type="hidden" name="lines\[\]" value=""/)
	assert.match(html, /<\/table>\s*<template>[\s\S]+name="lines\.__itrocks_row_1__\.order"/)
	assert.doesNotMatch(html, /name="[^"]+\.owner"/)
	assert.deepEqual(rows, [later, first])
})

test('renders columns and an add button for an empty collection', async () => {
	const html = await editComponents([], Row, { id: 'lines', name: 'lines' })
	assert.match(html, /<th scope="col">Label<\/th>/i)
	assert.match(html, /type="hidden" name="lines\[\]" value=""/)
	assert.match(html, /<button type="button" data-insert-row="first" aria-label="Insert first row"/)
	assert.match(html,
		/<th class="component-column-toggle"[^>]*>[^]*?data-insert-row="last" aria-label="Insert first row"/)
	assert.doesNotMatch(html, /<label|aria-labelledby|name="lines\.1\./)
})

test('renders all sorted sub-fields with one-based names, stable paths and an empty collection marker', async () => {
	const rows  = [Object.assign(new Row(), { id: 8, label: 'Later', order: 2 }), new Row()]
	const field = { id: 'lines', name: 'lines', presentation: SubFields }
	const edit  = await editComponents(rows, Row, field)
	const view  = await outputComponents(rows, Row, async (row, key) => String(row[key]), field)

	for (const { html } of [edit, view]) {
		assert.doesNotMatch(html, /<table|lines\.owner/)
		assert.match(html, /data-property="lines\.label" data-index="1"/)
		assert.match(html, /data-property="lines\.order" data-index="2"/)
	}
	assert.match(edit.html, /name="lines\.2\.id" value="8"/)
	assert.match(edit.html, /name="lines\.2\.label"[^>]*value="Later"/)
	assert.match(edit.html, /name="lines\[\]"/)
	assert.match(edit.html, /name="lines\.__itrocks_row_1__\.label"/)
	assert.match(view.html, /<label>Label<\/label><div>Later<\/div>/i)
	assert.doesNotMatch(view.html, /<button|<input|<template/)
})

test('renders sorted component values in the same columns without editing controls', async () => {
	const later = Object.assign(new Row, { label: 'Later', order: 10 })
	const first = Object.assign(new Row, { label: 'First', order: 2 })
	const html  = await outputComponents([later, first], Row, async (row, key) => String(row[key]))

	assert.match(html, /<table class="component-table" data-component-output\s*>/)
	assert.match(html, /<th scope="col">Label<\/th>[\s\S]*<th scope="col">Order<\/th>/i)
	assert.match(html, /<td\s*>First<\/td>[\s\S]*<td\s*>2<\/td>[\s\S]*<td\s*>Later<\/td>[\s\S]*<td\s*>10<\/td>/)
	assert.doesNotMatch(html, /<input|<button|<tfoot|component-column-toggle|data-component-control|row-insertion/)
	assert.doesNotMatch(html, /data-additional-column|row-selection|<th[^>]*>Owner/i)
})

test('renders read-only component cells without registering them as editable controls', async () => {
	const { File } = require('@itrocks/class-file')
	class ReadOnlyRow extends Row {}
	File(require.resolve('./fixture'))(ReadOnlyRow)
	ReadOnly()(ReadOnlyRow.prototype, 'label')

	const row = Object.assign(new ReadOnlyRow(), { label: 'Assigned value' })
	const html = await editComponents([row], ReadOnlyRow, { id: 'lines', name: 'lines' })
	assert.match(html, /<td\s*><div data-read-only id="lines\.1\.label">Assigned value<\/div><\/td>/)
	assert.doesNotMatch(html, /name="lines\.[^"]+\.label"/)
	assert.match(html, /data-component-control\s*><input[^>]*name="lines\.1\.order"/)
})

test('omits invisible component columns and omits conditional controls in matching rows', async () => {
	const { File } = require('@itrocks/class-file')
	const { Hidden, hiddenOf, Invisible, invisibleOf, visibilityOf } = require('@itrocks/property-view')
	const { HTML, OUTPUT } = require('@itrocks/transformer')
	class VisibilityRow extends Row {}
	File(require.resolve('./fixture'))(VisibilityRow)
	Invisible(HTML, OUTPUT)(VisibilityRow.prototype, 'order')
	Invisible(HTML, EDIT, OUTPUT, 'if_empty')(VisibilityRow.prototype, 'label')
	Hidden(HTML, EDIT, OUTPUT)(VisibilityRow.prototype, 'order')
	const first = Object.assign(new VisibilityRow, { label: '', order: 2 })
	const later = Object.assign(new VisibilityRow, { label: 'Later', order: 10 })
	const field = { id: 'lines', name: 'lines' }
	assert.deepEqual(hiddenOf(first, 'order'), [{ formats: [HTML], actions: [EDIT, OUTPUT] }])
	assert.deepEqual(invisibleOf(first, 'order'), [{ formats: [HTML], actions: [OUTPUT] }])
	assert.equal(visibilityOf(first, 'order', HTML, EDIT), 'hidden')
	assert.equal(visibilityOf(first, 'order', HTML, OUTPUT), 'invisible')
	assert.equal(visibilityOf(first, 'label', HTML, OUTPUT), 'visible')
	assert.equal(await visibilityOf(first, 'label', HTML, OUTPUT, () => Promise.resolve('')), 'invisible')
	const edited = await editComponents([first, later], VisibilityRow, field)

	assert.doesNotMatch(edited, /name="lines\.1\.label"/)
	assert.match(edited, /name="lines\.2\.label"[^>]*value="Later"/)
	assert.match(edited, /<th scope="col">Order<\/th>/i)
	const output = await outputComponents([first, later], VisibilityRow, async (row, key) => row[key] || 'fallback')
	assert.doesNotMatch(output, /<th scope="col">Order<\/th>|fallback/i)
	assert.match(output, /<th scope="col">Label<\/th>[\s\S]*Later/i)
})
