<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\Category;
use App\Services\ChatbotService;
use App\Services\SecurityAudit;
use Illuminate\Support\Facades\Log;

class CategoryController extends Controller
{
    private function success($data = null, string $message = null, int $status = 200)
    {
        $payload = ['success' => true];
        if ($message !== null) $payload['message'] = $message;
        if ($data !== null) $payload['data'] = $data;
        return response()->json($payload, $status);
    }

    private function fail(string $message, int $status = 422)
    {
        return response()->json(['success' => false, 'message' => $message], $status);
    }

    // GET /api/categories
    public function index()
    {
        $categories = Category::orderBy('name')->get();
        return $this->success($categories);
    }

    // GET /api/categories/{id}
    public function show($id)
    {
        $category = Category::find($id);
        if (!$category) return $this->fail('Category not found', 404);
        return $this->success($category);
    }

    // POST /api/admin/categories
    public function store(Request $request)
    {
        $this->authorize('create', Category::class);

        $data = $request->validate(['name' => 'required|string|max:255|unique:categories,name']);
        $category = Category::create($data);
        Log::info('[Category] Created category: ' . $category->name . ' (ID: ' . $category->id . ')');
        SecurityAudit::adminAction('category_created', (int) auth()->id(), ['category_id' => $category->id]);
        ChatbotService::refreshKnowledge();
        return $this->success($category, 'Category created', 201);
    }

    // PUT /api/admin/categories/{id}
    public function update(Request $request, $id)
    {
        $category = Category::find($id);
        if (! $category) {
            return $this->fail('Category not found', 404);
        }

        $this->authorize('update', $category);

        $data = $request->validate(['name' => 'required|string|max:255|unique:categories,name,' . $id]);
        $category->update($data);
        Log::info('[Category] Updated category: ' . $category->name . ' (ID: ' . $category->id . ')');
        SecurityAudit::adminAction('category_updated', (int) auth()->id(), ['category_id' => $category->id]);
        ChatbotService::refreshKnowledge();
        return $this->success($category, 'Category updated');
    }

    // DELETE /api/admin/categories/{id}
    public function destroy($id)
    {
        $category = Category::find($id);
        if (! $category) {
            return $this->fail('Category not found', 404);
        }

        $this->authorize('delete', $category);

        Log::info('[Category] Deleted category: ' . $category->name . ' (ID: ' . $category->id . ')');
        SecurityAudit::adminAction('category_deleted', (int) auth()->id(), ['category_id' => $category->id]);
        $category->delete();
        ChatbotService::refreshKnowledge();
        return $this->success(null, 'Category deleted');
    }
}
