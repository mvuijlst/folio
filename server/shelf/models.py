import copy

from django.conf import settings
from django.db import models


class Record(models.Model):
    """Something one user keeps in the app and syncs between devices, stored as the app sends it.

    `uid` is the id the device gave it. `modified` is when a device last changed it (the
    newer change wins); `changed` is when the server stored it, which is what other devices
    ask "what's new since …" against. Deleted records stay as tombstones so the deletion
    reaches every device.
    """
    KEY = ''     # what the record is called in a sync change: {"id", "modified", "deleted", KEY: data}
    LABEL = ''   # the field of `data` that is copied to a column of the same name, for the admin

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='%(class)ss')
    uid = models.CharField(max_length=64)
    data = models.JSONField(default=dict, blank=True)
    deleted = models.BooleanField(default=False)
    modified = models.DateTimeField()
    changed = models.DateTimeField(db_index=True)

    class Meta:
        abstract = True
        ordering = ['-changed']
        constraints = [models.UniqueConstraint(fields=['user', 'uid'], name='unique_%(class)s_per_user')]

    def store_unedited(self, **fields):
        """For the server's own jobs: store `fields` with a new `changed`, only if no device saved
        the record since it was read (the same `modified`). `modified` stays, as nobody edited it:
        a later stamp would make an edit a device saved earlier, but sent later, lose (Spread Me,
        2.51.1). Nor another job (the same `changed`): two that read the same copy would otherwise
        each write over the other (review of 2.52.2). → False when the record was stored since:
        the caller leaves it as it is now, for its next run."""
        from django.utils import timezone
        when = timezone.now()
        if not type(self).objects.filter(pk=self.pk, modified=self.modified, changed=self.changed, deleted=False).update(changed=when, **fields):
            return False
        for key, value in fields.items():
            setattr(self, key, value)
        self.changed = when
        return True

    def as_change(self):
        return {
            'id': self.uid,
            'modified': self.modified.isoformat().replace('+00:00', 'Z'),
            'deleted': self.deleted,
            self.KEY: None if self.deleted else self.data,
        }


class BookQuerySet(models.QuerySet):
    def update(self, **fields):
        """`data` in an update (a job's, store_unedited's) is stored as reads, as by save()."""
        if 'data' in fields:
            from .works import as_reads
            fields['stored'] = as_reads(fields.pop('data'))
        return super().update(**fields)


class Book(Record):
    """One book on one user's shelf. The lists it is on are part of `data` ("lists")."""
    KEY = 'book'
    LABEL = 'title'

    title = models.CharField(max_length=300, blank=True)
    objects = BookQuerySet.as_manager()

    # What is stored, from 3.0 stage 2 (docs/plans/reading-records-plan.md): the book with reads
    # (works.to_reads), in the same `data` column. `data` is still the book as every part of Folio
    # knows it, with reviews and reading lists: read from what is stored (works.from_reads) and kept
    # on the row, so a change made to it is stored by save(). The two are exact copies of each
    # other (manage.py check_reads). A query on a key of the book goes to `stored`; the keys the
    # reads take (reviews, the reading lists, progress) are not asked for in queries.
    stored = models.JSONField(default=dict, blank=True, db_column='data')

    def _get_data(self):
        if getattr(self, '_kept', None) is None or self._kept_of is not self.stored:
            from .works import as_kept
            self._kept, self._kept_of = as_kept(self.stored, share=True), self.stored
        return self._kept

    def _set_data(self, value):
        from .works import onto_stored
        self.stored = onto_stored(self.stored, value)   # its reads as they are, where the change isn't about them
        # Data that had reads already (a 3.0 copy's) is read back as kept now when asked for.
        self._kept, self._kept_of = (value, self.stored) if self.stored is not value else (None, None)

    data = property(_get_data, _set_data)   # in place of the abstract Record's field


    def store_unedited(self, **fields):
        """As Record's; `data` is laid onto the reads as stored, as by save()."""
        if 'data' in fields:
            from .works import onto_stored
            fields['stored'] = onto_stored(self.stored, fields.pop('data'))
        return super().store_unedited(**fields)

    def as_change(self):
        """As sync gives it out (schema 4, 3.0; 5, 3.13.0): with its reads, as stored."""
        from .works import as_reads
        change = super().as_change()
        if not self.deleted:
            change['book'] = copy.deepcopy(self.stored) if isinstance(self.stored, dict) and 'reads' in self.stored else as_reads(self.data)
        return change

    def save(self, *args, **kwargs):
        if getattr(self, '_kept', None) is not None and self._kept_of is self.stored:
            self.data = self._kept   # what was changed in `data` in place
        if kwargs.get('update_fields') is not None:   # save(update_fields=['data', …]) as before
            kwargs['update_fields'] = ['stored' if f == 'data' else f for f in kwargs['update_fields']]
        super().save(*args, **kwargs)

    # A book in the Trash (docs/using.md, "Trash") is still a record, so it syncs and can be put
    # back on any device; its `data` says when it went (`trashed`). Whatever reads the shelf goes
    # through `shelf` and never sees it. `kept` is every book not deleted for good, the Trash
    # included: for what must know a trashed book is there (the booklog import, which posts are
    # claimed). Nothing else asks for `deleted=False` itself (test_trash checks).
    @classmethod
    def shelf(cls, user):
        """The books on `user`'s shelf: neither deleted nor in the Trash."""
        return cls.kept(user).exclude(stored__has_key='trashed')

    @classmethod
    def kept(cls, user):
        """Every book of `user` not deleted for good, the Trash included."""
        return cls.objects.filter(user=user, deleted=False)

    def __str__(self):
        return self.title or self.data.get('isbn') or self.uid


class BookVersion(models.Model):
    """An earlier copy of a book: what its `data` was before a write changed it.

    Kept by the database itself, not by Python: a trigger on shelf_book (migration 0006) copies the
    row as it was whenever `data` changes, whoever writes it (a sync, the booklog import, a cover
    job, publishing, a hand-run fix, an `.update()`). It also prunes: a book keeps its last
    VERSIONS_KEPT copies, and every copy younger than VERSIONS_DAYS days besides. The app shows
    them on a book's page (`/api/history`) and can bring one back as a change made now.
    """
    book = models.ForeignKey(Book, on_delete=models.CASCADE, related_name='versions')
    data = models.JSONField(default=dict, blank=True)
    deleted = models.BooleanField(default=False)
    modified = models.DateTimeField(help_text='When a device last changed it, as it was.')
    changed = models.DateTimeField(help_text='When the server stored it, as it was.')
    at = models.DateTimeField(help_text='When a later write replaced it.')

    class Meta:
        ordering = ['-id']
        indexes = [models.Index(fields=['book', '-id'])]

    def __str__(self):
        return f'{self.book} before {self.at:%Y-%m-%d %H:%M}'


VERSIONS_KEPT = 20   # the trigger (migration 0006) says the same
VERSIONS_DAYS = 30


class List(Record):
    """One of a user's lists of books (to read, library, lent out, …).

    Lists that share a "group" in `data` are either-or: the app keeps a book on at most one
    of them.
    """
    KEY = 'list'
    LABEL = 'name'

    name = models.CharField(max_length=300, blank=True)

    def __str__(self):
        return self.name or self.uid


class Term(Record):
    """A word the user keeps in two languages: for now a role of people on a book (terms.js).

    `data` is {"kind", "nl", "en", "aliases", "gone"}; `value` is the word stored on books.
    """
    KEY = 'term'
    LABEL = 'value'

    value = models.CharField(max_length=300, blank=True)

    def __str__(self):
        return self.value or self.uid


class Library(models.Model):
    """Whether, and as what, a user's shelf can be read by anyone (docs/plans/public-library-plan.md).

    The admin grants it (`allowed`); the owner turns it on (`enabled`) and chooses the lists
    (`public: true` in a list's own data). The library is at /u/<slug>. Not a synced record:
    the slug must be unique across accounts, and turning sharing off has to take effect at once.
    """
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='library')
    allowed = models.BooleanField(default=False, help_text='This account may show its library to the public.')
    enabled = models.BooleanField(default=False, help_text='The owner has turned sharing on.')
    slug = models.SlugField(max_length=40, unique=True, help_text='The name in the address: /u/<name>.')
    title_en = models.CharField('title (English)', max_length=120, blank=True)
    title_nl = models.CharField('title (Dutch)', max_length=120, blank=True)
    about_en = models.TextField('introduction (English)', max_length=1000, blank=True)
    about_nl = models.TextField('introduction (Dutch)', max_length=1000, blank=True)
    changed = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name_plural = 'libraries'

    def __str__(self):
        return self.slug

    def save(self, *args, **kwargs):
        if not self.slug:
            from .public import free_slug
            self.slug = free_slug(self.user.get_username())
        super().save(*args, **kwargs)


class HardcoverLink(models.Model):
    """Which Hardcover entry a book on the shelf is, and what the sync last sent it
    (docs/plans/hardcover-sync-plan.md). Kept apart from the book's own `data`, so that the sync
    neither marks a book changed nor sends it to the devices or the booklog.

    `uid` is the book's. No `user_book_id` means the book matched nothing on Hardcover (yet).
    `created` says the sync added the entry itself, so it may also take it away again; an entry
    that was there already is only ever updated. `reads` are the ids of the reads it added.
    """
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='hardcover_links')
    uid = models.CharField(max_length=64)
    user_book_id = models.IntegerField(null=True, blank=True)
    book_id = models.IntegerField(null=True, blank=True, help_text="Hardcover's book")
    created = models.BooleanField(default=False, help_text='The sync added this entry on Hardcover.')
    reads = models.JSONField(default=list, blank=True, help_text='Ids of the reads the sync added.')
    sent = models.CharField(max_length=64, blank=True, help_text='A hash of what was last sent.')
    error = models.TextField(blank=True)
    checked = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['user', 'uid'], name='unique_hardcover_link_per_user')]

    def __str__(self):
        return f'{self.uid} → {self.user_book_id or "unmatched"}'


class JobRun(models.Model):
    """When a job the server does by the clock last ran, and last worked (jobs.py)."""
    name = models.CharField(max_length=32, unique=True)
    ran = models.DateTimeField()
    done = models.DateTimeField(null=True, blank=True, help_text='The last time it worked.')
    error = models.CharField(max_length=300, blank=True, help_text='What went wrong the last time, if anything did.')

    def __str__(self):
        return self.name
