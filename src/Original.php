<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline;

use Carbon\Carbon;
use Flarum\Database\AbstractModel;
use Flarum\Post\Post;
use Flarum\User\User;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $id
 * @property int $user_id
 * @property int|null $post_id
 * @property string $path
 * @property string $base_name
 * @property string $type
 * @property int $size
 * @property Carbon $created_at
 * @property-read User $user
 * @property-read Post|null $post
 */
class Original extends AbstractModel
{
    protected $table = 'redline_originals';

    protected $casts = ['created_at' => 'datetime'];

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return BelongsTo<Post, $this> */
    public function post(): BelongsTo
    {
        return $this->belongsTo(Post::class);
    }
}
