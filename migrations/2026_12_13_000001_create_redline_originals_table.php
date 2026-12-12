<?php

declare(strict_types=1);

use Flarum\Database\Migration;
use Illuminate\Database\Schema\Blueprint;

// Pictures kept from before an edit, when the admin turns that on. The bytes live on a private disk.
return Migration::createTable('redline_originals', function (Blueprint $table): void {
    $table->increments('id');
    $table->unsignedInteger('user_id');
    $table->unsignedInteger('post_id')->nullable();
    $table->string('path', 255);
    $table->string('base_name', 255);
    $table->string('type', 100);
    $table->unsignedInteger('size');
    $table->dateTime('created_at')->index();

    $table->index('user_id');
    $table->index('post_id');

    $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
    $table->foreign('post_id')->references('id')->on('posts')->nullOnDelete();
});
