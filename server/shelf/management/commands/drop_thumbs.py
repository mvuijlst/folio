"""Takes out of the books the small pictures they carry inside, where the server keeps the cover.

    manage.py drop_thumbs [--user NAME] [--dry-run]

A cover of your own travels inside its edition as a small picture (`thumb`, a data: URL), so it
shows at once and without an account. Once the server keeps it as files (`cover` "covers/…")
that copy is dead weight: by 2026-12-05 it was 26 MB of the shelf's 37. Since 2.49.7 a sync
leaves it out and the app drops it once a cover is kept; this command does it for the books
from before (covers.without_thumbs). A changed book keeps its `modified` and gets a new
`changed`, so every device fetches it; a book saved meanwhile is left for the next run.
Repeatable.
"""
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db.models import TextField
from django.db.models.functions import Cast
from django.utils import timezone

from shelf import covers
from shelf.models import Book


class Command(BaseCommand):
    help = 'Drop the small pictures inside books whose cover the server keeps as a file (repeatable).'

    def add_arguments(self, parser):
        parser.add_argument('--user', help='whose shelf (default: everyone\'s)')
        parser.add_argument('--dry-run', action='store_true', help='say how many; change nothing')

    def handle(self, user, dry_run, **options):
        users = get_user_model().objects.all()
        if user:
            users = users.filter(username=user)
            if not users:
                raise CommandError(f'There is no user "{user}".')
        books = saved = skipped = 0
        for account in users:
            rows = Book.kept(account).annotate(text=Cast('stored', TextField())).filter(text__contains='"thumb": "data:')
            for row in rows.order_by('pk'):
                data = covers.without_thumbs(row.data)
                if data is row.data:
                    continue
                books += 1
                saved += len(str(row.data)) - len(str(data))
                if dry_run:
                    continue
                # Only over the book as it was read: one saved meanwhile waits for the next run.
                if not Book.kept(account).filter(pk=row.pk, modified=row.modified).update(data=data, changed=timezone.now()):
                    skipped += 1
        verb = 'Would drop' if dry_run else 'Dropped'
        self.stdout.write(f'{verb} the inside pictures of {books} books (about {saved // 1048576} MB)'
                          + (f'; {skipped} changed meanwhile, left for another run' if skipped else '') + '.')
