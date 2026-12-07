"""
测试 API 连接和各项功能
模拟 Chrome 扩展中的 API 调用逻辑
"""
import json
import urllib.request
import urllib.error
import sys
import os

API_KEY = os.environ.get('AI_TRANSLATOR_API_KEY', '')
BASE_URL = os.environ.get('AI_TRANSLATOR_BASE_URL', 'https://vip.fluapi.com/v1')
MODEL = os.environ.get('AI_TRANSLATOR_MODEL', 'deepseek-v4.1-flash')


def chat_completion(messages, temperature=0.3, max_tokens=None):
    """调用 OpenAI 兼容的 chat/completions 接口"""
    url = BASE_URL.rstrip('/') + '/chat/completions'
    body = {
        "model": MODEL,
        "messages": messages,
        "temperature": temperature,
        "stream": False
    }
    if max_tokens:
        body["max_tokens"] = max_tokens

    data = json.dumps(body).encode('utf-8')
    req = urllib.request.Request(url, data=data, method='POST')
    req.add_header('Content-Type', 'application/json')
    req.add_header('Authorization', 'Bearer ' + API_KEY)

    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            result = json.loads(resp.read().decode('utf-8'))
            return result['choices'][0]['message']['content'].strip()
    except urllib.error.HTTPError as e:
        body = e.read().decode('utf-8', errors='replace')
        print(f"HTTP Error {e.code}: {body}")
        raise
    except Exception as e:
        print(f"Error: {e}")
        raise


def test_connection():
    """测试1: 基本连接"""
    print("\n=== 测试1: API 连接测试 ===")
    result = chat_completion(
        [{"role": "user", "content": '请回复"连接成功"四个字。'}],
        temperature=0, max_tokens=20
    )
    print(f"连接成功！模型响应: {result}")
    return True


def test_translate_en_to_zh():
    """测试2: 英文翻译为中文"""
    print("\n=== 测试2: 英文->中文翻译 ===")
    text = "Artificial intelligence is transforming the way we work and live, enabling machines to perform tasks that once required human intelligence."
    system = "你是一个专业翻译引擎。请将用户提供的文本翻译为中文。要求：1. 仅输出翻译结果，不要包含任何解释。2. 保持原文的格式。3. 如果原文已经是目标语言，直接输出原文。"
    user = f"请将以下自动检测文本翻译为中文：\n\n{text}"
    result = chat_completion(
        [{"role": "system", "content": system}, {"role": "user", "content": user}],
        temperature=0.2
    )
    print(f"原文: {text}")
    print(f"翻译: {result}")
    return True


def test_translate_zh_to_en():
    """测试3: 中文翻译为英文"""
    print("\n=== 测试3: 中文->英文翻译 ===")
    text = "人工智能正在改变我们的生活和工作方式，让机器能够完成过去只有人类才能完成的任务。"
    system = "你是一个专业翻译引擎。请将用户提供的文本翻译为英文。要求：1. 仅输出翻译结果，不要包含任何解释。2. 保持原文的格式。3. 如果原文已经是目标语言，直接输出原文。"
    user = f"请将以下自动检测文本翻译为英文：\n\n{text}"
    result = chat_completion(
        [{"role": "system", "content": system}, {"role": "user", "content": user}],
        temperature=0.2
    )
    print(f"原文: {text}")
    print(f"翻译: {result}")
    return True


def test_batch_translate():
    """测试4: 批量翻译"""
    print("\n=== 测试4: 批量翻译 ===")
    texts = [
        "Hello world",
        "Good morning",
        "Thank you very much",
        "I love programming",
        "The weather is nice today"
    ]
    system = "你是一个专业翻译引擎。请将用户提供的 JSON 数组中的每一段文本翻译为中文。要求：1. 仅输出一个 JSON 数组，包含与输入相同数量的翻译结果。2. 数组中每个元素对应输入数组中相同位置的翻译。3. 不要输出任何 JSON 数组以外的内容。4. 保持原文的格式风格。"
    user = "请翻译以下 JSON 数组中的每段文本为中文，并以 JSON 数组格式输出翻译结果：\n\n" + json.dumps(texts, ensure_ascii=False)
    result = chat_completion(
        [{"role": "system", "content": system}, {"role": "user", "content": user}],
        temperature=0.2, max_tokens=4000
    )
    print(f"输入: {texts}")
    json_str = result.strip()
    json_str = json_str.replace('```json', '').replace('```', '').strip()
    translated = json.loads(json_str)
    print(f"批量翻译结果: {translated}")
    if isinstance(translated, list) and len(translated) == len(texts):
        print("OK 批量翻译数量匹配")
        return True
    else:
        print("FAIL 批量翻译数量不匹配")
        return False


def test_summarize():
    """测试5: 网页总结"""
    print("\n=== 测试5: 网页总结 ===")
    title = "人工智能的发展与应用"
    content = """人工智能（AI）是计算机科学的一个分支，致力于创造能够模拟人类智能的机器。
近年来，随着深度学习和大数据技术的发展，AI取得了突破性进展。
在医疗领域，AI被用于疾病诊断和药物研发，大幅提高了诊断准确率。
在交通领域，自动驾驶技术正在逐步成熟，有望减少交通事故。
在教育领域，AI可以实现个性化教学，根据学生的学习情况调整教学内容。
然而，AI的发展也带来了隐私安全、就业替代等社会问题，需要各界共同关注和应对。
未来，AI将继续深刻改变人类社会的方方面面。"""
    system = "你是一个专业的内容总结助手。请对用户提供的网页内容进行总结。要求：1. 用中文输出。2. 提供一段简洁的总体摘要（2-3句话）。3. 列出3-5个要点（用项目符号）。4. 格式清晰易读。"
    user = f"请总结以下网页内容：\n\n标题：{title}\n\n正文内容：\n{content}"
    result = chat_completion(
        [{"role": "system", "content": system}, {"role": "user", "content": user}],
        temperature=0.4, max_tokens=2000
    )
    print(f"标题: {title}")
    print(f"总结结果:\n{result}")
    return True


def main():
    if not API_KEY:
        print("请设置环境变量 AI_TRANSLATOR_API_KEY 后再运行测试。")
        print("示例（PowerShell）: $env:AI_TRANSLATOR_API_KEY='sk-xxxx'")
        sys.exit(1)

    print("=" * 60)
    print("AI 翻译助手 - API 功能测试")
    print(f"Base URL: {BASE_URL}")
    print(f"Model: {MODEL}")
    print("=" * 60)

    results = []
    tests = [
        ("API 连接", test_connection),
        ("英译中", test_translate_en_to_zh),
        ("中译英", test_translate_zh_to_en),
        ("批量翻译", test_batch_translate),
        ("网页总结", test_summarize),
    ]

    for name, func in tests:
        try:
            success = func()
            results.append((name, success))
        except Exception as e:
            print(f"FAIL {name} 测试失败: {e}")
            results.append((name, False))

    print("\n" + "=" * 60)
    print("测试结果汇总:")
    for name, success in results:
        status = "PASS 通过" if success else "FAIL 失败"
        print(f"  {name}: {status}")
    print("=" * 60)

    if all(s for _, s in results):
        print("\n所有测试通过！")
        sys.exit(0)
    else:
        print("\n部分测试失败，需要修复。")
        sys.exit(1)


if __name__ == '__main__':
    main()
