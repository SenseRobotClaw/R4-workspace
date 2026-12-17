"""Translate human-readable CLI text using the locale selected by the launcher."""
import os


def locale():
    return "en" if os.environ.get("R4_LANG") == "en" else "zh-CN"


def tr(chinese, english):
    return english if locale() == "en" else chinese
