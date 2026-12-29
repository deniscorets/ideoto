# Does the system find the icon of the installed app? Run on Linux, needs GTK 4.
import gi
gi.require_version("Gtk", "4.0")
from gi.repository import Gtk
theme = Gtk.IconTheme()
theme.set_theme_name("Adwaita")
found = theme.has_icon("ideoto")
print("ok    icon is found" if found else "FAIL icon is not found", theme.get_icon_sizes("ideoto"))
raise SystemExit(not found)
