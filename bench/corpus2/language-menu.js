class LanguageMenu {
  constructor(locale) {
    this.locale = locale;
    this.names = new Intl.DisplayNames(locale, { type: 'language' });
  }

  options(enabledTags, selectedTag) {
    const options = enabledTags.map((tag) => ({
      value: tag,
      label: this.names.of(tag),
      selected: tag === selectedTag,
    }));

    return options.sort((left, right) => this.compareLabels(left.label, right.label));
  }

  compareLabels(left, right) {
    const collator = new Intl.Collator(this.locale, { sensitivity: 'base' });
    return collator.compare(left, right);
  }
}

module.exports = { LanguageMenu };
