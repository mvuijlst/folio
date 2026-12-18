"""When past reads started, from the booklog's git history (3.0; docs/plans/reading-records-plan.md).

    manage.py fill_started --user NAME [--repo PATH] [--dry-run]

A post the booklog put on Reading was committed so ("Lezende: …", "Herlezen: …", "Voortgang …",
or the post's first commit): the first commit in which the post says `status: reading` is the
day that read started. Each finished read of a post that has no start day yet gets it: on its
review (`started`), or, for a read finished without one, on its list entry (works.js toReads
reads both). Only a day before or on the day it was finished counts. The booklog's history
begins on 2026-07-07; earlier reads keep no start day. Changes nothing a device saved since.
"""
import re
import subprocess
from collections import defaultdict

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError

from shelf.models import Book

POSTS = 'site/content/posts/'
CANDIDATE = re.compile(r'^(Lezende|Herlezen|Voortgang|Add|Te lezen|Bewerkt)\b')
READING = re.compile(r'^status:\s*["\']?reading["\']?\s*$', re.M)


def git(repo, *args):
    return subprocess.run(['git', '-C', str(repo), *args], capture_output=True, text=True, encoding='utf-8', check=True).stdout


def start_days(repo):
    """{post slug: the first day its post said it was being read}."""
    out, commit, day, subject = {}, None, None, ''
    seen = defaultdict(list)   # slug → [(day, commit)] of the commits that might say so
    for line in git(repo, 'log', '--format=@%H\t%ad\t%s', '--date=short', '--name-only', '--', POSTS).splitlines():
        if line.startswith('@'):
            commit, day, subject = line[1:].split('\t', 2)
        elif line.startswith(POSTS) and line.endswith('.md') and CANDIDATE.match(subject):
            seen[line[len(POSTS):-3]].append((day, commit))
    for slug, commits in seen.items():
        for day, commit in sorted(commits):   # oldest first
            try:
                text = git(repo, 'show', f'{commit}:{POSTS}{slug}.md')
            except subprocess.CalledProcessError:
                continue   # gone in that commit
            front = text.split('\n---', 1)[0]
            if READING.search(front):
                out[slug] = day
                break
    return out


class Command(BaseCommand):
    help = "Fills in when past reads started, from the booklog's git history."

    def add_arguments(self, parser):
        parser.add_argument('--user', required=True)
        parser.add_argument('--repo', help='a clone of the booklog (default: BOEKEN_REPO_PATH)')
        parser.add_argument('--dry-run', action='store_true')

    def handle(self, user, repo=None, dry_run=False, **_):
        account = get_user_model().objects.filter(username=user).first()
        if not account:
            raise CommandError(f'No user {user}')
        repo = repo or settings.BOEKEN_REPO
        if not repo:
            raise CommandError('No booklog: give --repo or set BOEKEN_REPO_PATH.')
        days = start_days(repo)
        filled = books = skipped = 0
        for row in Book.kept(account):
            data = row.data
            changed = False
            reviews = [r for r in data.get('reviews') or [] if isinstance(r, dict)]
            for r in reviews:
                day = days.get(str(r.get('boeken') or ''))
                if day and r.get('date') and not r.get('started') and day <= r['date']:
                    r['started'] = day
                    filled += 1
                    changed = True
            # A read finished without a review: its post is the book's own, its day the Read list's.
            lists = data.get('lists') if isinstance(data.get('lists'), dict) else {}
            entry = lists.get('read') if isinstance(lists.get('read'), dict) else None
            day = days.get(str(data.get('boeken') or ''))
            if (entry and day and not entry.get('started') and not any(r.get('boeken') == data.get('boeken') for r in reviews)
                    and day <= str(entry.get('at') or '')[:10]):
                entry['started'] = day
                filled += 1
                changed = True
            if not changed:
                continue
            books += 1
            if not dry_run and not row.store_unedited(data=data):
                skipped += 1
        self.stdout.write(f"{len(days)} posts were put on Reading in the booklog's history; "
                          f'{filled} reads of {books} books get their start day'
                          + (' (dry run, nothing written)' if dry_run else f', {skipped} changed meanwhile and left for next time') + '.')
