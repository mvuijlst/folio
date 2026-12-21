"""The test runner (TEST_RUNNER in settings.py): Django's own, with a fast password hasher.

Most of the time of the tests went into hashing the passwords of their users. The hasher is
set here and nowhere else, not by a variable of the environment or a word on the command
line, so only a run of the tests can have it: the server, its jobs and a shell never load this.
"""
from django.test.runner import DiscoverRunner
from django.test.utils import override_settings

FAST = override_settings(PASSWORD_HASHERS=['django.contrib.auth.hashers.MD5PasswordHasher'])


class Runner(DiscoverRunner):
    def setup_test_environment(self, **kwargs):
        super().setup_test_environment(**kwargs)
        FAST.enable()

    def teardown_test_environment(self, **kwargs):
        FAST.disable()
        super().teardown_test_environment(**kwargs)
