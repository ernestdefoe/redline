<?php

declare(strict_types=1);

use Flarum\Database\Migration;
use Illuminate\Database\Schema\Blueprint;

// One row per "Update image in post": the upload the edit replaced and the one that replaced it.
// Laravel names every index and foreign key here (with the table prefix): never name one by hand.
return Migration::createTable('redline_replacements', function (Blueprint $table): void {
    $table->increments('id');
    $table->unsignedInteger('user_id');
    $table->unsignedInteger('old_file_id');
    $table->unsignedInteger('new_file_id');
    $table->dateTime('created_at')->index();

    $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
    $table->foreign('old_file_id')->references('id')->on('fof_upload_files')->cascadeOnDelete();
    $table->foreign('new_file_id')->references('id')->on('fof_upload_files')->cascadeOnDelete();
    // PostgreSQL indexes no foreign key by itself: the settle lookup and the cascades need these.
    $table->index('user_id');
    $table->index('old_file_id');
    $table->index('new_file_id');
});
