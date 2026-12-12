<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline\Job;

use ErnestDefoe\Redline\ReplacedFiles;
use Flarum\Post\Post;
use Flarum\Queue\AbstractJob;

/** Queued, so deleting from remote storage (S3 and the like) never slows the post down. */
class SettleReplacements extends AbstractJob
{
    public function __construct(public readonly int $postId)
    {
        parent::__construct();
    }

    public function handle(ReplacedFiles $files): void
    {
        $post = Post::query()->find($this->postId);

        if ($post !== null) {
            $files->settle($post);
        }
    }
}
