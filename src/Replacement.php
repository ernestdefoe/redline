<?php

declare(strict_types=1);

namespace ErnestDefoe\Redline;

use Carbon\Carbon;
use Flarum\Database\AbstractModel;
use Flarum\User\User;
use FoF\Upload\File;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $id
 * @property int $user_id
 * @property int $old_file_id
 * @property int $new_file_id
 * @property Carbon $created_at
 * @property-read User $user
 * @property-read File $oldFile
 * @property-read File $newFile
 */
class Replacement extends AbstractModel
{
    protected $table = 'redline_replacements';

    protected $casts = ['created_at' => 'datetime'];

    /** @return BelongsTo<User, $this> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /** @return BelongsTo<File, $this> */
    public function oldFile(): BelongsTo
    {
        return $this->belongsTo(File::class, 'old_file_id');
    }

    /** @return BelongsTo<File, $this> */
    public function newFile(): BelongsTo
    {
        return $this->belongsTo(File::class, 'new_file_id');
    }
}
