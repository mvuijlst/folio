"""Runs a shelf through the reading records of 3.0 and back, and says what wouldn't come back.

    manage.py check_reads --user NAME [--show N]

Stage 1 of docs/plans/reading-records-plan.md: each book becomes reads (works.to_reads) and
then a book as kept now again (works.from_reads); a book that doesn't come back exactly as it
was is named. Also counts the reads by state. It changes nothing. Run it before the cut-over.
"""
import json

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError

from shelf import works
from shelf.models import Book


class Command(BaseCommand):
    help = 'Says which books would not come back the same from reading records (3.0). Changes nothing.'

    def add_arguments(self, parser):
        parser.add_argument('--user', required=True)
        parser.add_argument('--show', type=int, default=5, help='how many differing books to show')

    def handle(self, user, show, **_):
        account = get_user_model().objects.filter(username=user).first()
        if not account:
            raise CommandError(f'No user {user}')
        rows = Book.kept(account)   # the Trash too: its books keep their reads through the cut-over
        same, differ, states = 0, [], {}
        for row in rows:
            v3 = works.as_reads(row.stored)   # as stored since stage 2; a book stored before, as it would be
            for read in v3['reads']:
                states[read['state']] = states.get(read['state'], 0) + 1
            if works.as_reads(works.as_kept(v3)) == v3 and ('reads' in row.stored or works.as_kept(v3) == row.stored):
                same += 1
            else:
                differ.append(row)
        self.stdout.write(f'{same + len(differ)} books: {same} come back the same, {len(differ)} differ. '
                          f'Reads: {", ".join(f"{n} {s}" for s, n in sorted(states.items())) or "none"}.')
        for row in differ[:show]:
            self.stdout.write(f'  {row.title or row.uid} ({row.uid}): {json.dumps(row.data.get("reviews"), ensure_ascii=False)[:300]}')
