<?php

declare(strict_types=1);

/*
 * Redline for Flarum 2: edit a picture in the composer and put it back where it was.
 *
 * The editor itself is browser-only and loads when first opened. The server keeps a note of each
 * replacement (Api\ReplacementResource) and, once the post is saved, removes the pictures an edit
 * replaced (ReplacedFiles), or moves them to a private disk when the admin keeps originals.
 *
 * String literals only below, never one of our class constants read at load time: it would
 * autoload during boot and fatal every request while a deploy swaps composer's autoload map.
 */

use ErnestDefoe\Redline\Api\ForumFields;
use ErnestDefoe\Redline\Api\OriginalResource;
use ErnestDefoe\Redline\Api\ReplacementResource;
use ErnestDefoe\Redline\Console\Daily;
use ErnestDefoe\Redline\Console\PruneReplacements;
use ErnestDefoe\Redline\Listener\ForgetOriginals;
use ErnestDefoe\Redline\Listener\QueueSettle;
use ErnestDefoe\Redline\OriginalsDisk;
use Flarum\Api\Resource\ForumResource;
use Flarum\Extend;
use Flarum\Post\Event\Posted;
use Flarum\Post\Event\Revised;
use Flarum\User\Event\Deleting;

return [
    (new Extend\Frontend('forum'))
        ->js(__DIR__.'/js/dist/forum.js')
        // The editor, fetched the first time someone opens it.
        ->jsDirectory(__DIR__.'/js/dist/forum')
        ->css(__DIR__.'/less/forum.less'),

    (new Extend\Frontend('admin'))
        ->js(__DIR__.'/js/dist/admin.js')
        ->css(__DIR__.'/less/admin.less'),

    new Extend\Locales(__DIR__.'/locale'),

    new Extend\ApiResource(ReplacementResource::class),
    new Extend\ApiResource(OriginalResource::class),

    (new Extend\ApiResource(ForumResource::class))
        ->fields(ForumFields::class),

    (new Extend\Filesystem())
        ->disk('ernestdefoe-redline-originals', OriginalsDisk::class),

    (new Extend\Event())
        ->listen(Posted::class, QueueSettle::class)
        ->listen(Revised::class, QueueSettle::class)
        ->listen(Deleting::class, ForgetOriginals::class),

    (new Extend\User())
        ->registerPreference('redlineBeforeInsert', 'boolval', false),

    (new Extend\Settings())
        ->default('ernestdefoe-redline.keep_originals', false),

    (new Extend\Console())
        ->command(PruneReplacements::class)
        ->schedule(PruneReplacements::class, Daily::class),
];
