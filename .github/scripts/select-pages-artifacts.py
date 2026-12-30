#!/usr/bin/env python3
"""Select and extract the highest-version verified artifacts for both Pages channels."""

from __future__ import annotations

import hashlib
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

REPOSITORY = os.environ['GITHUB_REPOSITORY']
TOKEN = os.environ['GITHUB_TOKEN']
API_ROOT = f'https://api.github.com/repos/{REPOSITORY}'
HEADERS = {
    'Accept': 'application/vnd.github+json',
    'Authorization': f'Bearer {TOKEN}',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'lampa-sync-pages-deployer',
}
# Expected plugin identities are fixed per published channel.
EXPECTED_PLUGINS = {
    'production': {'production': 'Lampa Sync'},
    'test': {'test': 'Lampa Sync Test', 'debug': 'Lampa Sync Debug'},
}
MINIMUM_PRODUCTION_VERSION = (0, 1, 2)
MINIMUM_TEST_VERSION = (0, 1, 6, 19)


class SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, request, file_pointer, code, message, headers, new_url):
        old_host = urllib.parse.urlparse(request.full_url).netloc
        new_host = urllib.parse.urlparse(new_url).netloc
        next_headers = dict(request.header_items()) if old_host == new_host else {
            'User-Agent': 'lampa-sync-pages-deployer'
        }
        return urllib.request.Request(new_url, headers=next_headers, method=request.get_method())


OPENER = urllib.request.build_opener(SafeRedirectHandler())


def fetch_bytes(url: str) -> bytes:
    request = urllib.request.Request(url, headers=HEADERS)
    try:
        with OPENER.open(request, timeout=60) as response:
            return response.read()
    except urllib.error.HTTPError as error:
        detail = error.read().decode('utf-8', errors='replace')
        raise RuntimeError(f'HTTP {error.code} while fetching {url}: {detail}') from error


def api_json(path: str) -> dict:
    return json.loads(fetch_bytes(API_ROOT + path).decode('utf-8'))


def parse_version(value: str, channel: str) -> tuple[int, ...]:
    numeric = r'(0|[1-9][0-9]*)'
    dot = chr(92) + '.'
    pattern = f'{numeric}{dot}{numeric}{dot}{numeric}'
    if channel == 'test':
        pattern += f'-alpha{dot}{numeric}'
    match = re.fullmatch(pattern, value)
    if not match:
        raise RuntimeError(f'{channel} artifact has invalid version: {value}')
    return tuple(int(part) for part in match.groups())


def artifact_files(artifact: dict, run: dict, channel: str) -> tuple[dict, dict[str, bytes]]:
    archive = fetch_bytes(artifact['archive_download_url'])
    digest = artifact.get('digest')
    if not isinstance(digest, str) or not re.fullmatch(r'sha256:[0-9a-f]{64}', digest):
        raise RuntimeError(f"Artifact from run {run['id']} has no supported SHA-256 digest")
    actual_digest = hashlib.sha256(archive).hexdigest()
    if actual_digest != digest.removeprefix('sha256:'):
        raise RuntimeError(f"Artifact digest mismatch for run {run['id']} ({channel})")

    bundles = (
        {'Lampa-Sync.js': 'Lampa Sync'}
        if channel == 'production'
        else {
            'Lampa-Sync-test.js': 'Lampa Sync Test',
            'Lampa-Sync-debug.js': 'Lampa Sync Debug',
        }
    )
    try:
        with zipfile.ZipFile(io.BytesIO(archive)) as bundle:
            names = set(bundle.namelist())
            missing_bundles = set(bundles) - names
            if missing_bundles:
                raise RuntimeError(f"Artifact {run['id']} is missing bundles: {sorted(missing_bundles)}")
            files = {name: bundle.read(name) for name in bundles}
            if 'manifest.json' in names:
                manifest = json.loads(bundle.read('manifest.json').decode('utf-8'))
            else:
                # Build artifacts carry a compact ref/SHA/version manifest; this also
                # supports the existing alpha.19 artifact created before this workflow change.
                prefix = 'production-channel' if channel == 'production' else 'test-channel'
                legacy_names = {f'{prefix}.ref', f'{prefix}.sha', f'{prefix}.version'}
                if not legacy_names.issubset(names):
                    raise RuntimeError(f"Artifact {run['id']} has no supported channel manifest")
                manifest = {
                    'channel': channel,
                    'repository': REPOSITORY,
                    'source_ref': bundle.read(f'{prefix}.ref').decode('utf-8').strip(),
                    'source_sha': bundle.read(f'{prefix}.sha').decode('utf-8').strip(),
                    'version': bundle.read(f'{prefix}.version').decode('utf-8').strip(),
                    'plugins': EXPECTED_PLUGINS[channel],
                }
    except zipfile.BadZipFile as error:
        raise RuntimeError(f"Artifact from run {run['id']} is not a valid ZIP") from error

    if manifest.get('channel') != channel:
        raise RuntimeError(f"Artifact from run {run['id']} declares the wrong channel")
    if manifest.get('repository') != REPOSITORY:
        raise RuntimeError(f"Artifact from run {run['id']} declares the wrong repository")
    source_ref = manifest.get('source_ref', '')
    source_sha = manifest.get('source_sha', '')
    version = manifest.get('version', '')
    if source_ref != run.get('head_branch'):
        raise RuntimeError(f"Artifact ref {source_ref} does not match run branch {run.get('head_branch')}")
    if source_sha != run.get('head_sha'):
        raise RuntimeError(f"Artifact SHA {source_sha} does not match run SHA {run.get('head_sha')}")
    if not re.fullmatch(r'[0-9a-f]{64}', source_sha):
        raise RuntimeError(f"Artifact from run {run['id']} has an invalid source SHA")
    if manifest.get('plugins') != EXPECTED_PLUGINS[channel]:
        raise RuntimeError(f"Artifact from run {run['id']} declares unexpected plugin names")

    version_key = parse_version(version, channel)
    for filename, expected_name in bundles.items():
        header = files[filename].decode('utf-8', errors='replace').splitlines()[:8]
        if not any(line.strip() == f'* @name {expected_name}' for line in header):
            raise RuntimeError(f'{filename} has unexpected @name metadata')
        if not any(line.strip() == f'* @version {version}' for line in header):
            raise RuntimeError(f'{filename} version does not match manifest {version}')

    normalized_manifest = {
        'channel': channel,
        'repository': REPOSITORY,
        'source_ref': source_ref,
        'source_sha': source_sha,
        'version': version,
        'plugins': EXPECTED_PLUGINS[channel],
    }
    files['manifest.json'] = (json.dumps(normalized_manifest, sort_keys=True) + '\n').encode('utf-8')
    prefix = 'production-channel' if channel == 'production' else 'test-channel'
    files[f'{prefix}.ref'] = (source_ref + '\n').encode('utf-8')
    files[f'{prefix}.sha'] = (source_sha + '\n').encode('utf-8')
    files[f'{prefix}.version'] = (version + '\n').encode('utf-8')
    metadata = {
        'version': version,
        'version_key': version_key,
        'created_at': run.get('created_at', ''),
        'run_id': run['id'],
        'source_sha': source_sha,
        'source_ref': source_ref,
    }
    return metadata, files


def published_version_floor(channel: str) -> tuple[int, ...] | None:
    # Published files are never used to assemble the site. Their version headers
    # are consulted only as an additional no-downgrade guard.
    filenames = (
        ['Lampa-Sync.js']
        if channel == 'production'
        else ['Lampa-Sync-test.js', 'Lampa-Sync-debug.js']
    )
    versions = []
    for filename in filenames:
        url = f'https://twoulted5-netizen.github.io/lampa-sync/{filename}?version-floor={time.time_ns()}'
        request = urllib.request.Request(
            url,
            headers={
                'User-Agent': 'lampa-sync-pages-deployer',
                'Cache-Control': 'no-cache',
            },
        )
        try:
            with urllib.request.urlopen(request, timeout=15) as response:
                header = response.read(4096).decode('utf-8', errors='replace')
            match = re.search(r'@version\\s+([0-9A-Za-z.-]+)', header)
            if match:
                versions.append(parse_version(match.group(1), channel))
        except Exception as error:
            print(f'Published version guard unavailable for {filename}: {error}', file=sys.stderr)
    return max(versions) if versions else None


def allowed_run(run: dict, channel: str) -> bool:
    if run.get('status') != 'completed' or run.get('conclusion') != 'success':
        return False
    if run.get('event') not in ('push', 'workflow_dispatch'):
        return False
    if (run.get('head_repository') or {}).get('full_name') != REPOSITORY:
        return False
    branch = run.get('head_branch', '')
    if channel == 'production':
        return branch == 'main'
    return branch == 'refactor/settings-provider-boundaries' or branch.startswith('feature/')


def list_run_artifacts(run_id: int) -> list[dict]:
    artifacts = []
    page = 1
    while True:
        result = api_json(f'/actions/runs/{run_id}/artifacts?per_page=100&page={page}')
        batch = result.get('artifacts', [])
        artifacts.extend(batch)
        if len(batch) < 100:
            return artifacts
        page += 1


def select_channel(channel: str) -> tuple[dict, dict[str, bytes]]:
    workflow = 'build-production.yml' if channel == 'production' else 'build-test-channel.yml'
    artifact_name = 'lampa-sync-production' if channel == 'production' else 'lampa-sync-test'
    candidates = []

    # Scan every page. The artifact retention window, not an arbitrary run-count cap,
    # determines which historical builds can still be selected.
    page = 1
    retention_cutoff = datetime.now(timezone.utc) - timedelta(days=91)
    while True:
        query = urllib.parse.urlencode({
            'status': 'completed', 'per_page': 100, 'page': page,
            'sort': 'created', 'direction': 'desc',
        })
        runs = api_json(f'/actions/workflows/{workflow}/runs?{query}').get('workflow_runs', [])
        older_than_retention = False
        for run in runs:
            created_at = datetime.fromisoformat(run['created_at'].replace('Z', '+00:00'))
            if created_at < retention_cutoff:
                older_than_retention = True
                break
            if not allowed_run(run, channel):
                continue
            artifacts = list_run_artifacts(run['id'])
            matches = [item for item in artifacts if item.get('name') == artifact_name]
            # Older successful workflow runs may predate artifact publication.
            for artifact in matches:
                if artifact.get('expired') or artifact.get('size_in_bytes', 0) <= 0:
                    continue
                metadata, files = artifact_files(artifact, run, channel)
                candidates.append((metadata, files))
        if older_than_retention or len(runs) < 100:
            break
        page += 1

    if not candidates:
        raise RuntimeError(f'No valid, unexpired {channel} build artifact found')

    metadata, files = max(candidates, key=lambda item: (item[0]['version_key'], item[0]['created_at']))
    minimum = MINIMUM_PRODUCTION_VERSION if channel == 'production' else MINIMUM_TEST_VERSION
    published_floor = published_version_floor(channel)
    if published_floor is not None:
        minimum = max(minimum, published_floor)
    if metadata['version_key'] < minimum:
        minimum_text = '0.1.2' if channel == 'production' else '0.1.6-alpha.19'
        raise RuntimeError(
            f"Highest available {channel} version {metadata['version']} is below the required "
            f'minimum {minimum_text} or the currently published version; refusing to publish a downgrade'
        )

    destination = Path('_artifacts') / channel
    destination.mkdir(parents=True, exist_ok=True)
    for filename, content in files.items():
        (destination / filename).write_bytes(content)
    print(
        f"Selected highest-version {channel}: version={metadata['version']} run={metadata['run_id']} "
        f"ref={metadata['source_ref']} sha={metadata['source_sha']}"
    )
    return metadata, files


def main() -> None:
    production, _ = select_channel('production')
    test, _ = select_channel('test')
    values = {
        'production_run_id': production['run_id'],
        'production_source_sha': production['source_sha'],
        'production_source_ref': production['source_ref'],
        'production_version': production['version'],
        'test_run_id': test['run_id'],
        'test_source_sha': test['source_sha'],
        'test_source_ref': test['source_ref'],
        'test_version': test['version'],
    }
    with Path(os.environ['GITHUB_OUTPUT']).open('a', encoding='utf-8') as stream:
        for key, value in values.items():
            stream.write(f'{key}={value}\n')


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print(f'Artifact selection failed: {error}', file=sys.stderr)
        raise
