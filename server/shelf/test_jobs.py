"""What the server does by the clock says when it last worked (jobs.py)."""
from datetime import timedelta
from io import StringIO
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import DatabaseError
from django.test import TestCase
from django.utils import timezone

from shelf import jobs
from shelf.models import JobRun


def job(name, **kw):
    return next(j for j in jobs.report(**kw) if j['name'] == name)


class Recorded(TestCase):
    def test_a_job_that_works_says_when(self):
        with jobs.recorded('booklog'):
            pass
        run = JobRun.objects.get(name='booklog')
        self.assertEqual((run.done, run.error), (run.ran, ''))
        self.assertFalse(job('booklog')['late'])

    def test_a_job_that_fails_says_why_and_keeps_when_it_last_worked(self):
        with jobs.recorded('booklog'):
            pass
        worked = JobRun.objects.get(name='booklog').done
        with self.assertRaises(CommandError):
            with jobs.recorded('booklog'):
                raise CommandError("fatal: unable to access 'https://me:secret@example.org/x.git'\nmore")
        said = job('booklog')
        self.assertEqual(said['done'], jobs.said(worked))
        self.assertNotEqual(said['ran'], said['done'])
        self.assertEqual(said['error'], "fatal: unable to access 'https://example.org/x.git'")
        with jobs.recorded('booklog'):
            pass
        self.assertEqual(job('booklog')['error'], '')

    def test_a_job_broken_off_did_not_work(self):
        with self.assertRaises(KeyboardInterrupt):
            with jobs.recorded('covers'):
                raise KeyboardInterrupt
        self.assertIsNone(JobRun.objects.get(name='covers').done)

    def test_a_dry_run_is_not_a_run(self):
        with jobs.recorded('booklog', really=False):
            pass
        self.assertFalse(JobRun.objects.exists())

    def test_a_record_that_cannot_be_written_stops_nothing(self):
        done = []
        with mock.patch.object(JobRun.objects, 'update_or_create', side_effect=DatabaseError('locked')), self.assertLogs('shelf.jobs', 'ERROR'):
            with jobs.recorded('booklog'):
                done.append(1)
        self.assertEqual(done, [1])


class Late(TestCase):
    def test_each_job_is_late_after_its_own_time(self):
        now = timezone.now()
        for name, limit in jobs.LATE.items():
            if name == 'backup':
                continue
            JobRun.objects.create(name=name, ran=now, done=now - limit + timedelta(minutes=1))
            self.assertFalse(job(name, now=now)['late'], name)
            JobRun.objects.filter(name=name).update(done=now - limit - timedelta(minutes=1))
            self.assertTrue(job(name, now=now)['late'], name)

    def test_never_heard_of_is_not_late_and_never_worked_is(self):
        self.assertEqual({(j['late'], j['done']) for j in jobs.report()}, {(False, None)})
        JobRun.objects.create(name='covers', ran=timezone.now(), error='x')
        self.assertTrue(job('covers')['late'])

    def test_the_nightly_copy_by_its_own_stamp(self):
        now = timezone.now()
        stamp = lambda hours: {'made': '2026-01-01T00:00:00Z', 'checked': jobs.said(now - timedelta(hours=hours))}
        self.assertFalse(job('backup', backup=stamp(30), now=now)['late'])
        self.assertTrue(job('backup', backup=stamp(37), now=now)['late'])
        for odd in ('', 'soon', '2026-13-45T00:00:00Z', '2026-01-01T00:00:00', None):
            jobs.report({'made': 'x', 'checked': odd})   # never an error in a sync


class Commands(TestCase):
    """Every command a timer runs records itself."""
    def setUp(self):
        self.user = get_user_model().objects.create_user('michel', password='x')

    def test_the_covers(self):
        call_command('fetch_covers', stdout=StringIO())
        self.assertTrue(JobRun.objects.get(name='covers').done)

    def test_the_booklog(self):
        with self.settings(BOEKEN_REPO=''), self.assertRaises(CommandError):
            call_command('sync_boeken', user='michel', stdout=StringIO())
        self.assertIn('BOEKEN_REPO_PATH', JobRun.objects.get(name='booklog').error)

    def test_the_booklog_tried_out(self):
        with self.settings(BOEKEN_REPO=''), self.assertRaises(CommandError):
            call_command('sync_boeken', user='michel', dry_run=True, stdout=StringIO())
        self.assertFalse(JobRun.objects.exists())

    def test_hardcover(self):
        with mock.patch('shelf.hardcover_sync.run', side_effect=__import__('shelf.hardcover', fromlist=['x']).Unavailable('no token')), self.assertRaises(CommandError):
            call_command('sync_hardcover', user='michel', stdout=StringIO())
        self.assertIn('no token', JobRun.objects.get(name='hardcover').error)

    def test_the_series(self):
        call_command('check_series', user='michel', stdout=StringIO())
        self.assertFalse(JobRun.objects.exists())   # without --write it only looks
        call_command('check_series', user='michel', write=True, stdout=StringIO())
        self.assertTrue(JobRun.objects.get(name='series').done)
