"""One module per coach. Each exposes NAME, HEIGHT, build(coll) -> Character."""
import importlib

ALL = ["bear", "monkey", "rabbit", "fox", "turtle", "hedgehog", "owl", "firefly"]


def load(name):
    return importlib.import_module("characters." + name)
