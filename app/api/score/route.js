import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { getAuthedUser } from '../../lib/auth-server';

export async function POST(req) {
                const user = await getAuthedUser(req);
                if (!user) {
                                    const trialToken = req.headers.get('x-trial-token');
                                    if (!trialToken) {
                                                        return Response.json({ error: 'ログインまたはお試しモードの開始が必要です' }, { status: 401 });
                                    }
                                    // consume_trial_callはservice_roleのみ実行可能（anon/authenticatedから
                                    // 直接呼んでp_capを上書きされたり、トークンなしで突破されたりするのを防ぐ）。
                                    const supabase = createClient(
                                                        process.env.NEXT_PUBLIC_SUPABASE_URL,
                                                        process.env.SUPABASE_SERVICE_ROLE_KEY
                                    );
                                    const { data: ok, error: trialError } = await supabase.rpc('consume_trial_call', {
                                                        p_token: trialToken,
                                    });
                                    if (trialError || !ok) {
                                                        return Response.json(
                                                                            { error: 'お試しモードの利用回数上限、または有効期限に達しました。新規登録してご利用ください。' },
                                                                            { status: 429 }
                                                        );
                                    }
                }

                try {
                                    const { prompt, kind } = await req.json();
                                    // 利用量の内訳を見るための呼び出しの種類（ログ用。英小文字と_のみ）
                                    const callKind = /^[a-z_]{1,40}$/.test(kind || '') ? kind : 'unknown';

                    const client = new Anthropic({
                                            apiKey: process.env.ANTHROPIC_API_KEY,
                    });

                    const message = await client.messages.create({
                                            model: 'claude-sonnet-5-5',
                                            max_tokens: 4096,
                                            messages: [
                                                        { role: 'user', content: prompt }
                                                                    ],
                    });

                    // claude-sonnet-5-5はデフォルトでthinkingが有効で、
                    // content[0]がthinkingブロックになることがあるため、
                    // type:'text'のブロックを明示的に探す。
                    const textBlock = (message.content || []).find(b => b.type === 'text');
                    const text = textBlock?.text || '';

                    console.error('score diag:', JSON.stringify({
                                    kind: callKind,
                                    stop_reason: message.stop_reason,
                                    stop_details: message.stop_details,
                                    content_types: (message.content || []).map(b => b.type),
                                    text_length: text.length,
                                    usage: message.usage,
                    }));

                    if (message.stop_reason === 'refusal') {
                                    return Response.json(
                                                { error: 'AIが安全上の理由でこの内容への回答を拒否しました。内容を少し変えて再度お試しください。' },
                                                { status: 422 }
                                    );
                    }
                    if (!text) {
                                    return Response.json(
                                                { error: 'AIから有効な応答が得られませんでした。もう一度お試しください。' },
                                                { status: 502 }
                                    );
                    }

                                    return Response.json({ text, content: text });
                } catch (error) {
                                    console.error('Anthropic API error:', error);
                                    // クレジット不足の場合は決まったメッセージを返す
                    const isCreditError = error.message?.includes('credit balance is too low') ||
                                                              error.message?.includes('insufficient_quota') ||
                                                              error.status === 402;
                                    return Response.json(
                                                {
                                                                            error: isCreditError
                                                                                ? 'AIクレジットが不足しています。管理者に連絡してください。'
                                                                                                            : 'AI処理に失敗しました',
                                                                            detail: error.message,
                                                                            creditError: isCreditError
                                                },
                                                { status: isCreditError ? 402 : 500 }
                                                        );
                }
}
