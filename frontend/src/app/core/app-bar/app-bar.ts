import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterLink } from '@angular/router';
import { AppBarService } from '../app-bar.service';


@Component({
    imports: [
        RouterLink,
        MatToolbarModule,
        MatButtonModule,
        MatIconModule
    ],
    selector: 'app-app-bar',
    styleUrl: './app-bar.scss',
    templateUrl: './app-bar.html',
})
export class AppBar {
    readonly state = inject(AppBarService).state;
}
