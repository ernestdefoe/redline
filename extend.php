<?php

declare(strict_types=1);

/*
 * Redline for Flarum 2.
 *
 * Members keep a list of items. Every read and write goes through the JSON:API resource in
 * Api\ItemResource, every permission through Access\ItemPolicy, and a new item tells the
 * administrators through a queued notification (Listener\QueueItemNotification).
 *
 * String literals only below, never one of our class constants read at load time: it would
 * autoload during boot and fatal every request while a deploy swaps composer's autoload map.
 */

use ErnestDefoe\Redline\Access\ItemPolicy;
use ErnestDefoe\Redline\Api\ForumFields;
use ErnestDefoe\Redline\Api\ItemResource;
use ErnestDefoe\Redline\Event\ItemCreated;
use ErnestDefoe\Redline\Item;
use ErnestDefoe\Redline\Listener\QueueItemNotification;
use ErnestDefoe\Redline\Notification\ItemCreatedBlueprint;
use Flarum\Api\Resource\ForumResource;
use Flarum\Extend;

return [
    (new Extend\Frontend('forum'))
        ->js(__DIR__.'/js/dist/forum.js')
        // Lazy chunks (the items page), fetched when first opened.
        ->jsDirectory(__DIR__.'/js/dist/forum')
        ->css(__DIR__.'/less/forum.less')
        ->route('/items', 'ernestdefoe-redline.items'),

    (new Extend\Frontend('admin'))
        ->js(__DIR__.'/js/dist/admin.js'),

    new Extend\Locales(__DIR__.'/locale'),

    new Extend\ApiResource(ItemResource::class),

    (new Extend\ApiResource(ForumResource::class))
        ->fields(ForumFields::class),

    (new Extend\Policy())
        ->modelPolicy(Item::class, ItemPolicy::class),

    // A notification's subject model needs its own API resource (here ItemResource), or every
    // notification list 500s.
    (new Extend\Notification()) // standards-ok: the subject, Item, has ItemResource
        ->type(ItemCreatedBlueprint::class, ['alert']),

    (new Extend\Event())
        ->listen(ItemCreated::class, QueueItemNotification::class),

    (new Extend\Settings())
        ->default('ernestdefoe-redline.title_max_length', 100),

    // Another extension (flarum/tags, say), wired in only while it is enabled. List its package in
    // composer.json's "suggest" AND extra.flarum-extension.optional-dependencies, so Flarum boots it
    // first. Never test for its classes instead.
    // (new Extend\Conditional())
    //     ->whenExtensionEnabled('<extension-id>', fn (): array => [
    //         (new Extend\ApiResource(ItemResource::class))->fields(Api\TagFields::class),
    //     ]),
];
