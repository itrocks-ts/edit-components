import { context }      from 'esbuild'
import { copyFileSync } from 'node:fs'
import { mkdirSync }    from 'node:fs'
import { readdirSync }  from 'node:fs'
import { writeFileSync } from 'node:fs'
import { resolve }     from 'node:path'
import { compile }     from 'sass'

const front = readdirSync('../src/front')
	.filter(file => file.endsWith('.ts') && (file !== 'build.ts'))
	.map(file => ({ in: '../src/front/' + file, out: file.slice(0, -3) }))

const browser = await context({
	alias: {
		'@itrocks/plugin': resolve('node_modules/@itrocks/plugin'),
		'@itrocks/table': resolve('node_modules/@itrocks/table')
	},
	bundle: true,
	entryPoints: [...front, { in: 'src/demo.ts', out: 'demo' }],
	external: ['@itrocks/edit-components/*'],
	format: 'esm',
	keepNames: true,
	minify: true,
	outdir: 'dist',
	splitting: true
})

mkdirSync('dist', { recursive: true })
copyFileSync('src/index.html', 'dist/index.html')
writeFileSync('dist/demo.css', compile('src/demo.scss').css)
copyFileSync('../src/selection-arrow.svg', 'dist/selection-arrow.svg')
copyFileSync('node_modules/prismjs/LICENSE', 'dist/prism-license.txt')

if (process.argv.includes('--serve')) {
	const { port } = await browser.serve({ host: '127.0.0.1', servedir: 'dist' })
	console.log(`http://127.0.0.1:${port}/`)
}
else {
	try {
		await browser.rebuild()
	}
	finally {
		await browser.dispose()
	}
}
