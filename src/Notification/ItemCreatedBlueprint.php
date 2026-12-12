<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline\Notification;

use ErnestDefoe\Redline\Item;
use Flarum\Database\AbstractModel;
use Flarum\Notification\AlertableInterface;
use Flarum\Notification\Blueprint\BlueprintInterface;
use Flarum\User\User;

/**
 * "X added an item." Its subject is the item, so core's notification list drops it as soon as the
 * reader can no longer see the item.
 */
class ItemCreatedBlueprint implements BlueprintInterface, AlertableInterface
{
    public function __construct(public readonly Item $item, public readonly User $from)
    {
    }

    public function getSubject(): ?AbstractModel
    {
        return $this->item;
    }

    public function getFromUser(): ?User
    {
        return $this->from;
    }

    public function getData(): mixed
    {
        return null;
    }

    public static function getType(): string
    {
        return 'redlineItemCreated';
    }

    public static function getSubjectModel(): string
    {
        return Item::class;
    }
}
