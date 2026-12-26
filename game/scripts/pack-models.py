#!/usr/bin/env python3
"""Trims a downloaded .glb to the animation clips the client plays.

    python3 -I scripts/pack-models.py source.glb public/models/name.glb Idle Run Death

Clip names are matched after the "Armature|" prefix is removed. Meshes, skins, materials and
textures are kept as they are. Accessors and buffer views that nothing refers to are dropped,
which is most of the file when a model ships with two dozen clips.
"""
import json
import struct
import sys

JSON_CHUNK = 0x4E4F534A
BIN_CHUNK = 0x004E4942


def read(path):
    data = open(path, 'rb').read()
    if data[:4] != b'glTF':
        sys.exit(f'{path} is not a .glb file')
    length = struct.unpack('<I', data[12:16])[0]
    doc = json.loads(data[20:20 + length])
    rest = 20 + length
    size = struct.unpack('<I', data[rest:rest + 4])[0]
    return doc, data[rest + 8:rest + 8 + size]


def clips(doc, wanted):
    kept = {}
    for animation in doc.get('animations', []):
        name = animation.get('name', '').split('|')[-1]
        if name in wanted and name not in kept:
            animation['name'] = name
            kept[name] = animation
    missing = [w for w in wanted if w not in kept]
    if missing:
        print(f'  no clip called {", ".join(missing)}')
    return list(kept.values())


def used_accessors(doc):
    used = set()
    for mesh in doc.get('meshes', []):
        for prim in mesh['primitives']:
            used.update(prim['attributes'].values())
            if 'indices' in prim:
                used.add(prim['indices'])
            for target in prim.get('targets', []):
                used.update(target.values())
    for skin in doc.get('skins', []):
        if 'inverseBindMatrices' in skin:
            used.add(skin['inverseBindMatrices'])
    for animation in doc.get('animations', []):
        for sampler in animation['samplers']:
            used.add(sampler['input'])
            used.add(sampler['output'])
    return used


def trim_channels(animation):
    used = sorted({c['sampler'] for c in animation['channels']})
    at = {old: new for new, old in enumerate(used)}
    animation['samplers'] = [animation['samplers'][i] for i in used]
    for channel in animation['channels']:
        channel['sampler'] = at[channel['sampler']]


def pack(doc, blob):
    keep = sorted(used_accessors(doc))
    accessor_at = {old: new for new, old in enumerate(keep)}
    accessors = [doc['accessors'][i] for i in keep]

    views = sorted({a['bufferView'] for a in accessors if 'bufferView' in a}
                   | {i['bufferView'] for i in doc.get('images', []) if 'bufferView' in i})
    view_at = {old: new for new, old in enumerate(views)}
    out = bytearray()
    new_views = []
    for old in views:
        view = dict(doc['bufferViews'][old])
        start = view.get('byteOffset', 0)
        chunk = blob[start:start + view['byteLength']]
        out.extend(b'\0' * (-len(out) % 4))
        view['byteOffset'] = len(out)
        view['buffer'] = 0
        out.extend(chunk)
        new_views.append(view)

    for accessor in accessors:
        if 'bufferView' in accessor:
            accessor['bufferView'] = view_at[accessor['bufferView']]
    for image in doc.get('images', []):
        if 'bufferView' in image:
            image['bufferView'] = view_at[image['bufferView']]
    for mesh in doc.get('meshes', []):
        for prim in mesh['primitives']:
            prim['attributes'] = {k: accessor_at[v] for k, v in prim['attributes'].items()}
            if 'indices' in prim:
                prim['indices'] = accessor_at[prim['indices']]
            prim['targets'] = [{k: accessor_at[v] for k, v in t.items()} for t in prim.get('targets', [])]
            if not prim['targets']:
                del prim['targets']
    for skin in doc.get('skins', []):
        if 'inverseBindMatrices' in skin:
            skin['inverseBindMatrices'] = accessor_at[skin['inverseBindMatrices']]
    for animation in doc.get('animations', []):
        for sampler in animation['samplers']:
            sampler['input'] = accessor_at[sampler['input']]
            sampler['output'] = accessor_at[sampler['output']]

    doc['accessors'] = accessors
    doc['bufferViews'] = new_views
    out.extend(b'\0' * (-len(out) % 4))
    doc['buffers'] = [{'byteLength': len(out)}]
    return bytes(out)


def write(path, doc, blob):
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    total = 12 + 8 + len(text) + 8 + len(blob)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total))
        f.write(struct.pack('<II', len(text), JSON_CHUNK) + text)
        f.write(struct.pack('<II', len(blob), BIN_CHUNK) + blob)


def main():
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    source, target, *wanted = sys.argv[1:]
    doc, blob = read(source)
    doc['animations'] = clips(doc, wanted)
    for animation in doc['animations']:
        trim_channels(animation)
    write(target, doc, pack(doc, blob))


if __name__ == '__main__':
    main()
