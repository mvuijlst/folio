"""Reading records, stage 2 (docs/plans/reading-records-plan.md): the server stores each book with
its reads (works.to_reads) in the same `data` column, now the field `stored`; models.Book.data
gives every part of Folio the book as kept before (works.from_reads). The two are exact copies of
each other: manage.py check_reads said so for every book on production before this ran.

The conversion changes no book, so it leaves `modified` and `changed` as they are (no device
fetches anything again) and files no earlier copy: the trigger of 0006 is off while it runs.
Back (migrate shelf 0006) gives every book as it was."""
from django.db import migrations, models

import importlib

versions = importlib.import_module('shelf.migrations.0006_book_versions')   # its trigger, KEEP and FORGET

BATCH = 500


def convert(apps, schema_editor, how):
    Book = apps.get_model('shelf', 'Book')
    with schema_editor.connection.cursor() as cursor:
        cursor.execute(versions.FORGET)
        rows, done = [], 0
        for row in Book.objects.only('id', 'stored').iterator(chunk_size=BATCH):
            new = how(row.stored)
            if new is not row.stored:
                row.stored = new
                rows.append(row)
            if len(rows) >= BATCH:
                Book.objects.bulk_update(rows, ['stored'])
                done += len(rows)
                rows = []
        Book.objects.bulk_update(rows, ['stored'])
        cursor.execute(versions.KEEP)


def to_reads(apps, schema_editor):
    from shelf.works import as_reads
    convert(apps, schema_editor, as_reads)


def to_reviews(apps, schema_editor):
    from shelf.works import as_kept
    convert(apps, schema_editor, as_kept)


class Migration(migrations.Migration):

    dependencies = [
        ('shelf', '0006_book_versions'),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.RemoveField('book', 'data'),
                migrations.AddField('book', 'stored', models.JSONField(blank=True, db_column='data', default=dict)),
            ],
        ),
        migrations.RunPython(to_reads, to_reviews),
    ]
