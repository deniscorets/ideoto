# The window of the disk image, for dmgbuild.
build = defines["build"]
format = "UDZO"
files = [build + "/Ideoto.app"]
symlinks = {"Applications": "/Applications"}
icon = build + "/Ideoto.app/Contents/Resources/icon.icns"
background = build + "/background.png"
window_rect = ((240, 240), (600, 408))
default_view = "icon-view"
show_status_bar = show_tab_view = show_toolbar = show_pathbar = show_sidebar = False
icon_size = 120
text_size = 14
icon_locations = {"Ideoto.app": (155, 185), "Applications": (445, 185)}
