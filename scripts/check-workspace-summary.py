"""Run with Python Playwright against a running syntaX site. Gemini is mocked."""

import argparse
import os
from urllib.parse import urljoin

from playwright.sync_api import expect, sync_playwright


def check(browser, url):
    page = browser.new_page()
    summary = "Dono operands int hain, isliye 17 / 2 ka result 8 aata hai."
    explanation = "Integer division ke baad average mein 8.0 store hota hai."
    original = "totalMarks / subjects"
    replacement = "(double) totalMarks / subjects"
    correction = f"double average = {replacement};"
    responses = [
        {"summary": summary, "explanation": explanation,
         "correction": f"```java\n{correction}\n```",
         "edit": {"original": original, "replacement": replacement}},
        {"explanation": explanation},
        {"summary": " \n ", "explanation": explanation},
    ]
    requests = []

    def mock(route):
        requests.append(route.request.post_data_json)
        route.fulfill(json=responses[len(requests) - 1])

    page.route("**/api/analyze", mock)
    page.goto(urljoin(url, "/workspace?example=marks-bug"))
    language = page.get_by_role("combobox", name="Answer language")
    analyze = page.get_by_role("button", name="Analyze code")
    heading = page.locator("#analysis-summary")
    body = page.locator("#analysis-explanation")
    language.select_option("hinglish")
    analyze.press("Enter")
    expect(heading).to_be_visible()
    expect(heading).to_have_text(summary)
    expect(body).to_have_text(explanation)
    expect(page.locator("#analysis-correction code")).to_have_text(correction)
    expect(page.locator("#edit-before")).to_have_text(original)
    expect(page.locator("#edit-after")).to_have_text(replacement)

    language.select_option("en")
    expect(heading).to_have_text(summary)
    expect(body).to_have_text(explanation)
    assert len(requests) == 1
    assert requests[0]["language"] == "hinglish"

    for count in (2, 3):
        analyze.press("Enter")
        expect(analyze).to_be_enabled()
        expect(heading).to_be_hidden()
        expect(heading).to_have_text("")
        expect(body).to_be_visible()
        expect(body).to_have_text(explanation)
        assert len(requests) == count
        assert requests[-1]["language"] == "en"
    page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site_url")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        check(browser, args.site_url)
        browser.close()
    print("Rendered summary, missing and blank summary, language retention, and exact fix passed.")
