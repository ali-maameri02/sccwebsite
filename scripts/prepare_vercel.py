"""Stage the Django API for Vercel and the React sites for Vercel or Netlify."""
import argparse
import json
from pathlib import Path
import shutil
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
IGNORED = shutil.ignore_patterns(
    'node_modules', 'dist', '__pycache__', '*.pyc', '*.sqlite3*', '.venv',
    '.env*', '.vercel', '.git', 'staticfiles',
)


def copy_files(source, target, names):
    target.mkdir(parents=True)
    for name in names:
        item = source / name
        if item.is_dir():
            shutil.copytree(item, target / name, ignore=IGNORED)
        else:
            shutil.copy2(item, target / name)


def copy_event_editor(target):
    source = ROOT / 'ai-preneur-frontend' / 'src'
    copy_files(source, target / 'ai-preneur-frontend' / 'src', [
        'EventContentEditor.tsx', 'event-editor.css', 'event.ts', 'api.ts',
    ])


def write_config(target, config):
    (target / 'vercel.json').write_text(json.dumps(config, indent=2) + '\n')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='A new directory for the staged Vercel roots')
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--api-origin', help='Public HTTPS origin of the separate Django deployment')
    mode.add_argument('--club-only', action='store_true', help='Stage SCC and Django together as a single Vercel project')
    parser.add_argument('--netlify', action='store_true', help='Stage both React frontends for Netlify')
    args = parser.parse_args()
    if args.netlify and not args.api_origin:
        parser.error('--netlify requires --api-origin.')
    if args.output.exists():
        parser.error('Choose a new output directory.')
    names = ['src', 'public', 'index.html', 'package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts']
    if args.club_only:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        copy_files(ROOT, args.output, [*names, 'backend', 'api', 'requirements.txt', 'vercel.json', '.vercelignore'])
        copy_event_editor(args.output)
        print(f'Staged the SCC frontend and shared Django project in {args.output}.')
        return

    url = urlsplit(args.api_origin)
    if url.scheme != 'https' or not url.hostname or url.username or url.password or url.path not in ('', '/') or url.query or url.fragment:
        parser.error('Use an HTTPS API origin without a path, credentials, query, or fragment.')
    args.output.mkdir(parents=True)

    api = args.output / 'django-api'
    copy_files(ROOT, api, ['backend', 'api', 'requirements.txt'])
    (api / '.python-version').write_text('3.12\n')
    (api / 'public').mkdir()
    (api / 'public' / 'robots.txt').write_text('User-agent: *\nDisallow: /\n')
    original = json.loads((ROOT / 'vercel.json').read_text())
    write_config(api, {
        'framework': None,
        'outputDirectory': 'public',
        'functions': original['functions'],
        'rewrites': [original['rewrites'][0]],
    })

    for name, source in [('club-frontend', ROOT), ('ai-preneur-frontend', ROOT / 'ai-preneur-frontend')]:
        target = args.output / name
        copy_files(source, target, names)
        if name == 'club-frontend':
            copy_event_editor(target)
        if args.netlify:
            # Vite copies this file into dist for both CLI uploads and Git builds.
            (target / 'public' / '_redirects').write_text(
                f'/api/*  {args.api_origin.rstrip("/")}/api/:splat  200!\n'
                '/*  /index.html  200\n'
            )
            (target / 'netlify.toml').write_text(
                '[build]\ncommand = "npm run build"\npublish = "dist"\n'
                '\n[build.environment]\nNODE_VERSION = "22"\n'
            )
            continue
        write_config(target, {
            'framework': 'vite',
            'buildCommand': 'npm run build',
            'outputDirectory': 'dist',
            'rewrites': [
                {'source': '/api/:path*', 'destination': f'{args.api_origin.rstrip("/")}/api/:path*'},
                {'source': '/(.*)', 'destination': '/index.html'},
            ],
        })
    frontend_host = 'Netlify' if args.netlify else 'Vercel'
    print(f'Staged the Vercel API and {frontend_host} frontends in {args.output}.')


if __name__ == '__main__':
    main()
