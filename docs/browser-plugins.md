# Standalone browser plugins

*This documentation was written by an artificial intelligence and may contain errors or approximations.
It has not yet been fully reviewed by a human. If anything seems unclear or incomplete,
please feel free to contact the author of this package.*

From the root of a repository clone, with Node.js 24 or later, install the demo dependencies and start its server.

```sh
npm --prefix demo ci
npm run start:demo
```

Open the local URL printed by the server. Toggle plugins in the tree to try them on the sample table. In the source
panel, choose JavaScript or TypeScript and copy the selected code. The demo maps the public import paths to its
browser build. To use your own HTTP server, run `npm run build:demo` to generate the assets in
`demo/dist/` from the sources in `demo/src/`, then open `demo/`. From `demo/`, use `npm run build`
and `npm start`.

## Add rows to a plain HTML table

Install the package with `npm install @itrocks/edit-components`. Load the JavaScript below as a browser entry
with a bundler that resolves package imports and CSS. The page supplies the table, its controls and the row
template. Pass the selected plugins to `tableByElement`.

In `index.html`:

```html
<table id="items" class="component-table">
	<thead>
		<tr>
			<th scope="col">Item</th>
			<th scope="col" class="component-column-toggle">
				<button type="button" data-insert-row="last" aria-label="Add item">+</button>
			</th>
		</tr>
	</thead>
	<tbody></tbody>
</table>
<template id="item-row">
	<tr>
		<td>New item</td>
		<td class="component-column-toggle">
			<button type="button" data-insert-row="last" aria-label="Add item">+</button>
		</td>
	</tr>
</template>
<script type="module" src="./main.js"></script>
```

In `main.js`:

```js
import { AppendRow } from '@itrocks/edit-components/append-row.js'
import { DynamicRows } from '@itrocks/edit-components/dynamic-rows.js'
import { tableByElement } from '@itrocks/edit-components/table.js'
import '@itrocks/edit-components/edit-components.css'

const table = document.querySelector('#items')
const template = document.querySelector('#item-row')
const dynamicRows = new DynamicRows({ template })
const appendRow = new AppendRow({ append: () => dynamicRows.insert(null) })

tableByElement(table, { plugins: [appendRow, dynamicRows] })
```

Click **+** to add a row. The button moves from the heading to the last row as the table fills.

## Dependencies

`Table` is the common host. Each arrow points from a plugin to the dependency it uses.

[![Plugin dependency tree with append and naming callbacks](plugin-dependencies.svg)](plugin-dependencies.svg)

The demo connects `AppendRow` to `DynamicRows`. You can supply any `append: () => void` callback.
`RowNames` supplies the optional naming callbacks to `DynamicRows`.

## Plugins

Import each plugin by name from its public subpath, for example
`import { RowSelection } from '@itrocks/edit-components/row-selection.js'`.

### `AdditionalColumns`

- Expands and collapses cells marked with `data-additional-column`.
- Place an `aria-expanded` button in the heading cell `.component-column-toggle`. Use `aria-expanded="false"`
  to start collapsed.
- The chevron leaves room for the append button while that button is visible.

### `AppendRow`

- Calls your `append: () => void` callback when a visible `data-insert-row="last"` button is activated.
- Put the button inside a `.component-column-toggle` cell in the heading and the row template. The stylesheet
  shows it in the heading when empty and beside the last row when populated.

### `AutomaticLastRow`

- Appends a new row when the last row receives focus or is edited and any field differs from the template default.
- Removes an unused trailing draft when the penultimate row returns to its defaults or focus leaves the table.
  Trailing drafts are omitted from form submission.
- Use `DynamicRows`, named fields in `data-component-control` cells and a hidden row ID inside each
  `.row-selection` cell, including in the template. A blank ID identifies a draft.

### `ComponentControls`

- Connects `TableEdit` to the inputs, selects and textareas in `data-component-control` cells.
- Sets the enclosing form’s encoding to `multipart/form-data` when the table or its adjacent row template
  contains a file input.

### `DeleteRows`

- Removes the selected rows through `DynamicRows` and `RowSelection`.
- Supply a footer button with the singular label as its text and the plural label in `data-remove-rows`.
  Include `%count%` where the number belongs.
- Within a form, saving the parent record applies the resulting collection.

### `DynamicRows`

- Supply a `template` whose first element is a `<tr>`. The plugin operates on the table’s first `<tbody>`.
- `insert(before)` inserts before the given row. `insert(null)` appends. Both return the new row.
  Use `remove(rows)` to remove rows.
- Optional `prepare(fragment, index)` runs before insertion with a running insertion index.
- Optional `renumber(rows, inserting)` receives the current rows in order after a change. `inserting` is
  `true` after insertion and `false` after removal.
- Works with plain cells, custom editors and form controls.

### `InsertRow`

- Uses `DynamicRows` to add a row at the top or below an existing row.
- Put a `data-insert-row="first"` button in the heading and a `td.row-insertion` cell in each row.
- Pass `new InsertRow({ inserted })` to receive the new row after each explicit insertion.

### `RowSelection`

- Selects rows and displays the action bar when rows are selected. Call `selected()` for custom actions.
- Put checkboxes in `.row-selection` cells. Mark the heading checkbox and the button in
  `tfoot.component-actions` with `data-toggle-rows`.
- Put the action buttons in a single footer cell immediately before the footer toggle cell. The plugin
  adjusts its column span to keep the actions alongside the toggle as columns are shown or hidden.
- The heading and footer controls cycle through all rows, no rows and the last partial selection.

### `TableEdit`

- Provides cell editing from `@itrocks/table`. Import it from `@itrocks/edit-components/table-edit.js`
  and add it to the plugin list.
- Pair it with `ComponentControls` when the cells already contain their own form controls.

## Naming form fields

- `RowNames` supplies the optional `prepare` and `renumber` callbacks for dotted field names such as `crew.1.role`.
- Pass the row template’s placeholder to the constructor, for example `new RowNames('ROW')`, and call its
  methods from the matching `DynamicRows` callbacks.
- Give the template and existing rows a hidden `<prefix>.id` field and a selection checkbox with a numbered
  `aria-label` in each `.row-selection` cell.
- The helper numbers fields by row position, including nested fields, and keeps existing DOM IDs stable.
