<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline\Listener;

use ErnestDefoe\Redline\ReplacedFiles;
use Flarum\User\Event\Deleting;

/** The rows go with the user by foreign key; the files on the private disk need removing by hand. */
class ForgetOriginals
{
    public function __construct(private readonly ReplacedFiles $files)
    {
    }

    public function handle(Deleting $event): void
    {
        $this->files->forgetUser($event->user);
    }
}
