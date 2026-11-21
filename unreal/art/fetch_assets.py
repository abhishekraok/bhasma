"""Fetches the CC0 assets named in assets.json from Poly Haven into unreal/art-src/polyhaven/ and writes assets.lock.json
(every file with its URL, size and md5). Files already present with the right size are kept.
   python unreal/art/fetch_assets.py [--only textures|models|hdris] [--dry]
Downloads are data only (images, glTF, bin); nothing fetched is executed."""
import concurrent.futures as cf
import hashlib, json, os, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'art-src', 'polyhaven'))
UA = {'User-Agent': 'asset-fetch/1.0'}
API = 'https://api.polyhaven.com/files/'
ALLOWED_HOSTS = ('https://dl.polyhaven.org/',)
ALLOWED_EXT = ('.jpg', '.png', '.exr', '.hdr', '.gltf', '.bin')


def get_json(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return json.loads(r.read().decode('utf8'))


def plan(manifest, only):
    """-> list of (relative path, url, size, md5)"""
    jobs = []
    t = manifest['textures']
    if only in (None, 'textures'):
        for aid in t['ids']:
            f = get_json(API + aid)
            for m in t['maps']:
                e = f.get(m, {}).get(t['res'], {}).get('jpg')
                if e:
                    jobs.append(('textures/%s/%s' % (aid, e['url'].split('/')[-1]), e['url'], e['size'], e.get('md5')))
                else:
                    print('  no %s for %s' % (m, aid))
    m = manifest['models']
    if only in (None, 'models'):
        for aid in m['ids']:
            f = get_json(API + aid)
            res = '4k' if aid in m.get('res4k', []) else m['res']
            g = f.get('gltf', {})
            e = (g.get(res) or g.get('2k') or g.get('1k') or {}).get('gltf')
            if not e:
                print('  no gltf for %s (has %s)' % (aid, list(g.keys())))
                continue
            jobs.append(('models/%s/%s' % (aid, e['url'].split('/')[-1]), e['url'], e['size'], e.get('md5')))
            for rel, inc in e.get('include', {}).items():
                jobs.append(('models/%s/%s' % (aid, rel), inc['url'], inc['size'], inc.get('md5')))
    h = manifest['hdris']
    if only in (None, 'hdris'):
        for aid in h['ids']:
            f = get_json(API + aid)
            e = f.get('hdri', {}).get(h['res'], {}).get('exr') or f.get('hdri', {}).get(h['res'], {}).get('hdr')
            if e:
                jobs.append(('hdris/%s/%s' % (aid, e['url'].split('/')[-1]), e['url'], e['size'], e.get('md5')))
    return jobs


def fetch(job):
    rel, url, size, md5 = job
    if not url.startswith(ALLOWED_HOSTS) or not rel.lower().endswith(ALLOWED_EXT) or '..' in rel:
        return rel, 'refused'
    path = os.path.join(OUT, rel.replace('/', os.sep))
    if os.path.exists(path) and os.path.getsize(path) == size:
        return rel, 'kept'
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + '.part'
    for attempt in range(3):
        try:
            hsh = hashlib.md5()
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r, open(tmp, 'wb') as out:
                while True:
                    chunk = r.read(1 << 20)
                    if not chunk:
                        break
                    hsh.update(chunk); out.write(chunk)
            if os.path.getsize(tmp) != size or (md5 and hsh.hexdigest() != md5):
                raise IOError('size or checksum differs')
            os.replace(tmp, path)
            return rel, 'fetched'
        except Exception as ex:  # retried, then reported
            err = str(ex)
    return rel, 'FAILED ' + err


def main():
    only = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
    manifest = json.load(open(os.path.join(HERE, 'assets.json'), encoding='utf8'))
    jobs = plan(manifest, only)
    total = sum(j[2] for j in jobs)
    print('%d files, %.1f GB' % (len(jobs), total / 1e9))
    if '--dry' in sys.argv:
        return 0
    counts = {}
    with cf.ThreadPoolExecutor(8) as ex:
        for rel, state in ex.map(fetch, jobs):
            key = state.split(' ')[0]
            counts[key] = counts.get(key, 0) + 1
            if key in ('FAILED', 'refused'):
                print(' ', rel, state)
    print(counts)
    lock_path = os.path.join(HERE, 'assets.lock.json')
    lock = json.load(open(lock_path, encoding='utf8')) if os.path.exists(lock_path) else {}
    for rel, url, size, md5 in jobs:
        lock[rel] = {'url': url, 'size': size, 'md5': md5}
    with open(lock_path, 'w', encoding='utf8', newline='\n') as f:
        json.dump({k: lock[k] for k in sorted(lock)}, f, indent=1)
        f.write('\n')
    return 1 if counts.get('FAILED') or counts.get('refused') else 0


if __name__ == '__main__':
    sys.exit(main())
