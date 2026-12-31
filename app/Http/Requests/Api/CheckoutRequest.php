<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;

class CheckoutRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'address' => ['required', 'string', 'min:5', 'max:255'],
            'phone' => ['required', 'string', 'min:6', 'max:30', 'regex:/^[0-9+\s().-]+$/'],
        ];
    }
}
