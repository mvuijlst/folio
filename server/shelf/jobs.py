"""What the server does by itself, by the clock: when each job last ran, and whether it worked.

A timer that stopped, or a job that fails every time, says so nowhere but in the server's journal.
Each command a timer runs therefore records itself (`recorded`), and a staff account's app shows
it under Settings → About (views.sync sends `report`). The nightly copy runs as root, outside
Django, and keeps a stamp of its own (views.last_backup), which joins the others here.
"""
import logging
import re
from contextlib import contextmanager
from datetime import timedelta

from django.db import DatabaseError
from django.utils import timezone
from django.utils.dateparse import parse_datetime

from .models import JobRun

logger = logging.getLogger(__name__)
CREDENTIALS = re.compile(r'://[^/@\s]+@')   # in an address git quotes: not for a page

# The jobs, in the order they are shown, with how long one may go without having worked: its timer's
# interval, with room for a slow run, a missed one or a server that was off.
LATE = {
    'booklog': timedelta(minutes=30),   # every two minutes; an import can take ten
    'covers': timedelta(hours=3),       # every hour
    'backup': timedelta(hours=36),      # every night
    'hardcover': timedelta(hours=36),   # every night
    'series': timedelta(days=35),       # the first of the month
}


@contextmanager
def recorded(name, really=True):
    """Records that job `name` ran, and whether it worked. `really`: not for a dry run. What it raises
    goes on, and a record that can't be written never stops the job."""
    error = 'Stopped before it was done.'
    try:
        yield
        error = ''
    except Exception as err:
        said_so = CREDENTIALS.sub('://', f'{err}'.strip().split('\n')[0])
        error = (said_so or type(err).__name__)[:300]
        raise
    finally:
        if really:
            now = timezone.now()
            try:
                JobRun.objects.update_or_create(name=name, defaults={'ran': now, 'error': error, **({} if error else {'done': now})})
            except DatabaseError:
                logger.exception('Could not record that %s ran', name)


def report(backup=None, now=None):
    """[{name, ran, done, error, late}] for the app. `late`: it hasn't worked for longer than it
    should, by the server's own clock; a job never heard of isn't late. `backup`: views.last_backup()."""
    now = now or timezone.now()
    runs = {run.name: run for run in JobRun.objects.all()}
    out = []
    for name, limit in LATE.items():
        if name == 'backup':
            ran = done = moment(backup['checked']) if backup else None
            error = ''
        else:
            run = runs.get(name)
            ran, done, error = (run.ran, run.done, run.error) if run else (None, None, '')
        out.append({'name': name, 'ran': said(ran), 'done': said(done), 'error': error,
                    'late': bool(ran) and (done is None or now - done > limit)})
    return out


def moment(text):
    """A stamp as a time; None for what isn't one."""
    try:
        when = parse_datetime(text)
    except (TypeError, ValueError):
        return None
    return timezone.make_aware(when) if when and timezone.is_naive(when) else when


def said(when):
    return when.isoformat().replace('+00:00', 'Z') if when else None
