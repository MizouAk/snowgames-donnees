<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('products', 'price_minor')) {
            Schema::table('products', function (Blueprint $table) {
                $table->bigInteger('price_minor')->default(0)->after('description');
                $table->char('currency', 3)->default('MAD')->after('price_minor');
            });
        }

        if (Schema::hasColumn('products', 'price')) {
            foreach (DB::table('products')->select('id', 'price')->cursor() as $row) {
                $minor = (int) round((float) $row->price * 100);
                DB::table('products')->where('id', $row->id)->update(['price_minor' => $minor]);
            }

            Schema::table('products', function (Blueprint $table) {
                $table->dropColumn('price');
            });
        }

        if (! Schema::hasColumn('cart_items', 'unit_price_minor')) {
            Schema::table('cart_items', function (Blueprint $table) {
                $table->bigInteger('unit_price_minor')->default(0)->after('quantity');
                $table->char('currency', 3)->default('MAD')->after('unit_price_minor');
            });
        }

        foreach (DB::table('cart_items')->join('products', 'products.id', '=', 'cart_items.product_id')
            ->select('cart_items.id as cid', 'products.price_minor')->cursor() as $row) {
            DB::table('cart_items')->where('id', $row->cid)->update([
                'unit_price_minor' => (int) $row->price_minor,
            ]);
        }

        if (! Schema::hasColumn('orders', 'total_minor')) {
            Schema::table('orders', function (Blueprint $table) {
                $table->bigInteger('total_minor')->default(0)->after('customer_order_seq');
                $table->char('currency', 3)->default('MAD')->after('total_minor');
            });
        }

        if (Schema::hasColumn('orders', 'total')) {
            foreach (DB::table('orders')->select('id', 'total')->cursor() as $row) {
                $minor = (int) round((float) $row->total * 100);
                DB::table('orders')->where('id', $row->id)->update(['total_minor' => $minor]);
            }

            Schema::table('orders', function (Blueprint $table) {
                $table->dropColumn('total');
            });
        }

        if (! Schema::hasColumn('order_items', 'unit_price_minor')) {
            Schema::table('order_items', function (Blueprint $table) {
                $table->bigInteger('unit_price_minor')->default(0)->after('quantity');
                $table->bigInteger('line_total_minor')->default(0)->after('unit_price_minor');
                $table->char('currency', 3)->default('MAD')->after('line_total_minor');
            });
        }

        if (Schema::hasColumn('order_items', 'price')) {
            foreach (DB::table('order_items')->select('id', 'price', 'quantity')->cursor() as $row) {
                $unit = (int) round((float) $row->price * 100);
                $line = $unit * (int) $row->quantity;
                DB::table('order_items')->where('id', $row->id)->update([
                    'unit_price_minor' => $unit,
                    'line_total_minor' => $line,
                ]);
            }

            Schema::table('order_items', function (Blueprint $table) {
                $table->dropColumn('price');
            });
        }

        if (! Schema::hasTable('payments')) {
            Schema::create('payments', function (Blueprint $table) {
                $table->id();
                $table->foreignId('order_id')->constrained()->cascadeOnDelete();
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                $table->string('status', 32)->default('pending');
                $table->string('idempotency_key')->unique();
                $table->string('psp_reference')->nullable();
                $table->bigInteger('amount_minor');
                $table->char('currency', 3);
                $table->timestamps();
            });
        }

        if (! Schema::hasColumn('reviews', 'order_item_id')) {
            Schema::table('reviews', function (Blueprint $table) {
                $table->dropForeign(['product_id']);
                $table->dropForeign(['user_id']);
            });

            Schema::table('reviews', function (Blueprint $table) {
                $table->dropUnique(['product_id', 'user_id']);
            });

            DB::table('reviews')->delete();

            Schema::table('reviews', function (Blueprint $table) {
                $table->foreignId('order_item_id')->constrained('order_items')->cascadeOnDelete()->after('user_id');
                $table->unique(['user_id', 'product_id']);
                $table->foreign('product_id')->references('id')->on('products')->cascadeOnDelete();
                $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::table('reviews', function (Blueprint $table) {
            $table->dropForeign(['order_item_id']);
            $table->dropForeign(['product_id']);
            $table->dropForeign(['user_id']);
            $table->dropUnique(['user_id', 'product_id']);
            $table->dropColumn('order_item_id');
            $table->unique(['product_id', 'user_id']);
            $table->foreign('product_id')->references('id')->on('products')->cascadeOnDelete();
            $table->foreign('user_id')->references('id')->on('users')->cascadeOnDelete();
        });

        Schema::dropIfExists('payments');

        Schema::table('order_items', function (Blueprint $table) {
            $table->decimal('price', 10, 2)->default(0)->after('quantity');
        });

        foreach (DB::table('order_items')->select('id', 'unit_price_minor', 'quantity')->cursor() as $row) {
            $dec = number_format(((int) $row->unit_price_minor) / 100, 2, '.', '');
            DB::table('order_items')->where('id', $row->id)->update(['price' => $dec]);
        }

        Schema::table('order_items', function (Blueprint $table) {
            $table->dropColumn(['unit_price_minor', 'line_total_minor', 'currency']);
        });

        Schema::table('orders', function (Blueprint $table) {
            $table->decimal('total', 10, 2)->default(0)->after('customer_order_seq');
        });

        foreach (DB::table('orders')->select('id', 'total_minor')->cursor() as $row) {
            $dec = number_format(((int) $row->total_minor) / 100, 2, '.', '');
            DB::table('orders')->where('id', $row->id)->update(['total' => $dec]);
        }

        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn(['total_minor', 'currency']);
        });

        Schema::table('cart_items', function (Blueprint $table) {
            $table->dropColumn(['unit_price_minor', 'currency']);
        });

        Schema::table('products', function (Blueprint $table) {
            $table->decimal('price', 10, 2)->default(0)->after('description');
        });

        foreach (DB::table('products')->select('id', 'price_minor')->cursor() as $row) {
            $dec = number_format(((int) $row->price_minor) / 100, 2, '.', '');
            DB::table('products')->where('id', $row->id)->update(['price' => $dec]);
        }

        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn(['price_minor', 'currency']);
        });
    }
};
