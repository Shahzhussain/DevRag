"""
fetch_incidents.py — Downloads a curated set of real public incident postmortems
and saves them as clean .txt files in data/incidents/.

Run: python fetch_incidents.py
Requires: pip install trafilatura requests
"""

import os
import time
import requests
import trafilatura

OUTPUT_DIR = "data/incidents"

# Curated mix spanning different incident categories (config error, database,
# conflict/race-condition, hardware, cascading failure) — good variety for
# testing retrieval across different failure types.
INCIDENTS = [
    {
        "filename": "cloudflare-2025-bot-management-outage.txt",
        "url": "https://blog.cloudflare.com/18-november-2025-outage/",
        "title": "Cloudflare outage on November 18, 2025",
    },
    {
        "filename": "cloudflare-2019-cpu-exhaustion-regex.txt",
        "url": "https://web.archive.org/web/20211006055154/https://blog.cloudflare.com/details-of-the-cloudflare-outage-on-july-2-2019/",
        "title": "Cloudflare CPU exhaustion from a bad WAF regex (2019)",
    },
    {
        "filename": "github-2021-mysql-rename-deadlock.txt",
        "url": "https://github.blog/2021-12-01-github-availability-report-november-2021/",
        "title": "GitHub MySQL schema migration deadlock (Nov 2021)",
    },
    {
        "filename": "circleci-2021-jobs-stuck-not-running.txt",
        "url": "https://discuss.circleci.com/t/incident-report-november-8-2021-jobs-stuck-in-a-not-running-state/41890",
        "title": "CircleCI jobs stuck in not-running state (Nov 2021)",
    },
    {
        "filename": "slack-2021-aws-network-saturation.txt",
        "url": "https://slack.engineering/slacks-outage-on-january-4th-2021/",
        "title": "Slack outage from AWS network saturation (Jan 2021)",
    },
    {
        "filename": "discord-redis-failover-cascade.txt",
        "url": "https://status.discordapp.com/incidents/qk9cdgnqnhcn",
        "title": "Discord Redis failover cascading failure",
    },
]


def fetch_and_clean(url: str) -> str | None:
    """Fetch a URL and extract clean article text, stripping nav/footer/ads."""
    headers = {"User-Agent": "Mozilla/5.0 (compatible; DevRAG-ingest/1.0)"}
    resp = requests.get(url, headers=headers, timeout=20)
    resp.raise_for_status()

    text = trafilatura.extract(resp.text, include_comments=False, include_tables=True)
    return text


def main():
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    print(f"Fetching {len(INCIDENTS)} incident postmortems into {OUTPUT_DIR}/\n")

    succeeded, failed = [], []

    for item in INCIDENTS:
        out_path = os.path.join(OUTPUT_DIR, item["filename"])
        print(f"Fetching: {item['title']}")
        print(f"  URL: {item['url']}")

        try:
            text = fetch_and_clean(item["url"])
            if not text or len(text.strip()) < 200:
                raise ValueError("Extracted text was empty or too short — page may need manual saving.")

            # Prepend a small metadata header — useful for ingestion later
            header = f"Title: {item['title']}\nSource: {item['url']}\n\n"
            with open(out_path, "w", encoding="utf-8") as f:
                f.write(header + text)

            print(f"  Saved -> {out_path} ({len(text)} chars)\n")
            succeeded.append(item["filename"])

        except Exception as e:
            print(f"  FAILED: {e}\n")
            failed.append((item["filename"], item["url"], str(e)))

        time.sleep(1)  # be polite to servers

    print("=" * 60)
    print(f"Done. {len(succeeded)} succeeded, {len(failed)} failed.")
    if failed:
        print("\nFailed items — open these URLs manually and save the article text yourself:")
        for filename, url, err in failed:
            print(f"  - {filename}\n    {url}\n    Reason: {err}")


if __name__ == "__main__":
    main()