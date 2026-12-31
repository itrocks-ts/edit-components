[![npm version](https://img.shields.io/npm/v/@itrocks/edit-components?logo=npm)](https://www.npmjs.org/package/@itrocks/edit-components)
[![npm downloads](https://img.shields.io/npm/dm/@itrocks/edit-components?logo=npm)](https://www.npmjs.org/package/@itrocks/edit-components)
[![GitHub](https://img.shields.io/github/last-commit/itrocks-ts/edit-components?color=2dba4e&label=commit&logo=github)](https://github.com/itrocks-ts/edit-components)
[![issues](https://img.shields.io/github/issues/itrocks-ts/edit-components)](https://github.com/itrocks-ts/edit-components/issues)
[![discord](https://img.shields.io/discord/1314141024020467782?color=7289da&label=discord&logo=white)](https://25.re/ditr)

# edit-components

Displays and edits collections of component objects as tables or form fields.

*This documentation was written by an artificial intelligence and may contain errors or approximations.
It has not yet been fully reviewed by a human. If anything seems unclear or incomplete,
please feel free to contact the author of this package.*

## Usage

The framework activates the editor for properties such as `@Component() crew: CrewMember[]`.
Use `@SubForm(SubFields)` from `@itrocks/property-view` to display each item as consecutive fields in the
parent property list. Each field has a stable property path such as `notes.text` and a one-based `data-index`.
Click **+** to add an item and focus its first editable field. Click **Delete** below an item to remove it.
Save the parent form to apply the changes. The output view shows the fields without the buttons.

### Table

The default presentation is `SubTable`.

Use `@SubForm(SubFixedTable)` from `@itrocks/property-view` to let users edit a predefined set of rows.
The table keeps the usual field names, hidden row identifiers and keyboard navigation. It omits the
blank row, insertion and deletion controls. An empty table submits no entries. The save action must
still check the submitted identifiers against the collection the user may edit.
For a read-only property in a fixed table, the `td` itself carries the field ID and `data-read-only`
and contains the formatted value.
Each column uses the same control as a regular form, selected from the property's type and decorators.
When the form opens, rows appear in the order declared by `@Sort` on the component class.
Click **+** at the bottom right to append a row and focus its first editable field.
For an empty table, **+** appears in the heading.
The button stays visible when the last new row still has its default values. Opening the row actions hides it.
Focusing or changing a field in the last row appends another row as soon as a field differs from its default.
The cursor stays in the current field.
Restoring the defaults in the penultimate row or leaving the table removes the last row if it is new
and all its fields match their defaults. This includes nonempty defaults such as a sort order of zero
and both the label and ID of an object reference.

Open the row actions with the arrow at the right edge of the table. Use the arrow again to hide them.
Click a cell in the insertion column to add a row below it. Click the column heading to add a row at the top.
Select rows to show **Delete**. Save the parent form to apply the changes.
Click the field label to focus the first editable field in the table and select its text, where applicable.
Click the selection column header or the arrow below it to select all rows,
clear the selection or restore the last partial selection.
Check or uncheck all rows individually to clear that memory and cycle between all and none.
Leaving or reloading the form also clears it.
With no rows selected, the actions stay visible while the pointer is inside the action bar.

## API

`editComponents(values, type, field)` renders the collection asynchronously.
Pass the current component objects, their class, and the parent field's HTML `id` and `name`,
with an optional plain-text `caption`. Use the `id` and `name` returned by `controlField` in
[`@itrocks/form-controls`](https://github.com/itrocks-ts/form-controls).

Row field names follow the visible positions, starting at one, for example `crew.1.job`.
An existing row submits its ID as `crew.1.id`. A hidden field named `crew[]` with an empty value
represents an empty collection when the form includes no row fields for it. For a recursive component type,
save and reopen the form to add a further level under a new row.

`outputComponents(values, type, propertyOutput, field?)` displays the sorted values in read-only form.
The callback renders each value using the application’s normal output rules.

Both functions return table markup by default. Pass `presentation: SubFields` in `field` to receive an
`HtmlResponse` containing list items and the controls' asset dependencies. Set `field.property` to the property
name when it differs from the HTML field name.

See [dependency wiring](docs/dependencies.md) for browser activation and replacement.

## Standalone plugins

To compose an editor in a browser application, start with the
[standalone plugin guide](docs/browser-plugins.md). It includes the local demo, the dependency graph and
the markup and options required by each plugin.

The demo's source viewer supports JavaScript, TypeScript and HTML. The code language stays in the browser and is
shared with the table and Sync demos on the same origin.
