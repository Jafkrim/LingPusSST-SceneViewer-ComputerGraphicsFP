# Console Tools

[← Back to README](../README.md)

Available in the browser console while the dev server runs.

```js
lingpus.mode.current                       // 'menu' | 'playing' | 'paused' | 'editing'
lingpus.modules.status()                   // every module: idle | active | failed
lingpus.plugins.status()                   // every plugin: idle | ready | active | failed
lingpus.service.get('rendering').stats()   // geometries, textures, calls, triangles
```

A `failed` module or plugin has already printed its reason in the console.
