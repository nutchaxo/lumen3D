/* Toggle Grid — index.js */
PluginRegistry.implement('toggle-grid', {
  _mode: 0,

  init(ctx) {
    this._ctx = ctx;
    this._mode = 0;
    return this;
  },

  activate() {
    this._mode = (this._mode + 1) % 3;
    if (typeof VolumeViewer !== 'undefined') {
      VolumeViewer.setGridMode(this._mode);
    }
    return { active: this._mode > 0 };
  },

  getState() { return { gridMode: this._mode }; },

  setState(s) {
    if (Number.isInteger(s?.gridMode) && s.gridMode >= 0) {
      this._mode = s.gridMode % 3;
      if (typeof VolumeViewer !== 'undefined') VolumeViewer.setGridMode(this._mode);
      PluginRegistry.syncToolbarButton('toggle-grid', { active: this._mode > 0 });
    }
  },

  reset() { this.setState({ gridMode: 0 }); },

  dispose() { this._mode = 0; }
});
