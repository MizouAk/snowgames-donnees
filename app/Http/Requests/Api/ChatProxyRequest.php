<?php

namespace App\Http\Requests\Api;

use Illuminate\Foundation\Http\FormRequest;

class ChatProxyRequest extends FormRequest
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
            'message' => [
                'required',
                'string',
                'max:2000',
                'regex:/^[^\x00-\x08\x0B\x0C\x0E-\x1F\x7F]*$/u',
            ],
            'session_id' => ['sometimes', 'string', 'max:100', 'regex:/^[a-zA-Z0-9._:-]+$/'],
        ];
    }

    public function messages(): array
    {
        return [
            'message.regex' => 'The message contains invalid control characters.',
        ];
    }
}
