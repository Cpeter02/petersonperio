# Blog posts

Each post is one Markdown file in this folder. The file name is the web address,
so `gum-recession-basics.md` becomes petersonperio.com/blog/gum-recession-basics.

Start every file with this block:

```
---
title: What causes gum recession?
date: 2027-01-05
description: One or two sentences shown on the blog page and in search results.
author: Dr. Christopher Peterson
---
```

Then write the post. Use `## ` for a section heading, `- ` for a bullet list,
`**bold**`, `*italic*` and `[link text](/services#soft-tissue-grafting)`.

After adding or changing a post, run `node scripts/build-blog.mjs` from the repo
root and commit both the Markdown file and the files it updates in `blog/`.

For a post by Dr. Hunt, set `author: Dr. Carson Hunt`. His byline then links to his
page at /blog/dr-hunt, which lists his posts. Author pages are set up in
`authors.json`. Posts in Dr. Hunt's name go up only after Dr. Hunt has reviewed them.
