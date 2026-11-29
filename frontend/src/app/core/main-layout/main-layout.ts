import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AppBar } from '../app-bar/app-bar';
import { NavigationBar } from '../navigation-bar/navigation-bar';


@Component({
    selector: 'app-main-layout',
    imports: [
        AppBar,
        NavigationBar,
        RouterOutlet,
    ],
    templateUrl: './main-layout.html',
    styleUrl: './main-layout.scss',
})
export class MainLayout {
}
