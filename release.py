"""Prepare a Koma TV release or check the live Homebrew Channel feed."""
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from urllib.request import urlopen

root = Path(__file__).resolve().parent
app = json.loads((root / 'app/appinfo.json').read_text())
feed = root / 'apps.json'
data = json.loads(feed.read_text())
pkg, = [p for p in data['packages'] if p['id'] == app['id']]
manifest = pkg['manifest']
version = app['version']
release = json.loads((root / 'notes.json').read_text())
name = f"{app['id']}_{version}_all.ipk"
dest = root / 'homebrew' / name
url = 'https://raw.githubusercontent.com/trunten/lg-anime/main/homebrew/' + name
site = 'https://trunten.github.io/lg-anime/'


def check(condition, message):
    if not condition:
        raise SystemExit(message)


def sha(content):
    return hashlib.sha256(content).hexdigest()


def download(address):
    with urlopen(address, timeout=30) as response:
        return response.read()


def validate(path):
    with tempfile.TemporaryDirectory() as folder:
        subprocess.run(['dpkg-deb', '-x', str(path), folder], check=True)
        base = Path(folder) / 'usr/palm'
        built = json.loads((base / 'applications' / app['id'] / 'appinfo.json').read_text())
        info = json.loads((base / 'packages' / app['id'] / 'packageinfo.json').read_text())
        for obj in (built, info, manifest):
            check(obj['id'] == app['id'], 'Package ID mismatch')
        for obj in (built, info):
            check(obj['version'] == version, 'Rebuild the IPK for ' + version)


check(release['version'] == version, 'Update notes.json for the release')
notes = release['notes']
check(isinstance(notes, list) and 1 <= len(notes) <= 4 and
      all(isinstance(n, str) and 0 < len(n) <= 115 for n in notes),
      'Use one to four short release notes (115 characters each)')

if sys.argv[1:] == ['--live']:
    check(json.loads(download(site + 'apps.json')) == data, 'Update feed is stale')
    check(manifest['releaseNotes'] == notes, 'Release notes mismatch')
    check(json.loads(download(site)) == data, 'Pages feed differs from apps.json')
    check(pkg['version'] == manifest['version'] == version, 'Version mismatch')
    check(manifest['ipkUrl'] == url, 'Unexpected package URL')
    check(sha(download(url)) == manifest['ipkHash']['sha256'] == sha(dest.read_bytes()),
          'Package checksum mismatch')
    validate(dest)
    print('Verified live Homebrew feed and IPK', version)
elif len(sys.argv) == 2:
    source = Path(sys.argv[1])
    check(source.name == name, 'Expected ' + name)
    validate(source)
    digest = sha(source.read_bytes())
    if dest.exists():
        check(sha(dest.read_bytes()) == digest, 'Bump the app version before replacing a build')
    else:
        check(tuple(map(int, version.split('.'))) > tuple(map(int, pkg['version'].split('.'))),
              'New releases must increase the app version')
        dest.parent.mkdir(exist_ok=True)
        shutil.copyfile(source, dest)
    pkg['version'] = manifest['version'] = version
    manifest['releaseNotes'] = notes
    manifest['ipkUrl'] = url
    manifest['ipkHash']['sha256'] = digest
    feed.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n')
    print('Prepared apps.json and', dest.relative_to(root))
else:
    raise SystemExit('Usage: python3 release.py <built.ipk> or python3 release.py --live')
